import {
  readProductCodeNavigationForIssue,
  readRawReadingOrdersForIssue,
  readSeriesNavigationForIssue,
} from "../lib/read/reading-order-read";
import type {
  IssueReadingOrderContext,
  ProductCodeNavigationContext,
  RawReadingOrderEntryInput,
  RawReadingOrderInput,
  ReadingOrderNavigationStep,
  ReadingOrderStepLink,
  ReadingOrderTargetIssue,
  SeriesNavigationContext,
} from "../types/reading-order";

export async function getIssueSeriesNavigation(params: {
  issueId: string | number;
  us: boolean;
}): Promise<SeriesNavigationContext | null> {
  return readSeriesNavigationForIssue(params);
}

export async function getIssueProductCodeNavigation(params: {
  issueId: string | number;
  variantId?: string | number | null;
  us: boolean;
}): Promise<ProductCodeNavigationContext | null> {
  return readProductCodeNavigationForIssue(params);
}

export async function getIssueReadingOrderContexts(params: {
  issueId: string | number;
  us: boolean;
  currentIssueLabel?: string;
  includeMockFallback?: boolean;
}): Promise<IssueReadingOrderContext[]> {
  const { issueIdStr, containedUsIssueIds, currentPartByUsIssueId, readingOrders } =
    await readRawReadingOrdersForIssue({
      issueId: params.issueId,
      us: params.us,
    });

  const resolved = resolveIssueReadingOrderContexts({
    currentIssueId: issueIdStr,
    us: params.us,
    containedUsIssueIds,
    currentPartByUsIssueId,
    readingOrders,
  });

  if (resolved.length === 0 && params.includeMockFallback) {
    return buildMockReadingOrderContexts({
      us: params.us,
      currentIssueLabel: params.currentIssueLabel ?? "",
    });
  }

  return resolved;
}

function toStepLink(
  entry: RawReadingOrderEntryInput,
  us: boolean,
  targetFilter?: (target: ReadingOrderTargetIssue) => boolean,
): ReadingOrderStepLink {
  const filteredDeTargets = us
    ? []
    : entry.deTargets.filter((target) => !targetFilter || targetFilter(target));

  return {
    usIssueId: entry.fkIssue,
    usLabel: entry.usLabel,
    usUrl: entry.usUrl,
    position: entry.position,
    note: entry.note || undefined,
    deTargets: filteredDeTargets,
  };
}

function pickPartTargets(
  targets: ReadingOrderTargetIssue[],
  edge: "first" | "last",
): ReadingOrderTargetIssue[] {
  const partialTargets = targets.filter((t) => typeof t.partNumber === "number" && t.partNumber > 0);
  if (partialTargets.length === 0) return targets;

  const boundaryPart =
    edge === "first"
      ? Math.min(...partialTargets.map((t) => t.partNumber as number))
      : Math.max(...partialTargets.map((t) => t.partNumber as number));

  // Keep complete reprints (partNumber == null) plus only the boundary part (e.g. 1/3 or 3/3)
  return targets.filter(
    (t) => t.partNumber == null || t.partNumber === boundaryPart,
  );
}

function hasExternalLinkTarget(
  link: ReadingOrderStepLink | null,
  currentIssueId: string,
  us: boolean,
): boolean {
  if (!link) return false;
  if (us) {
    return link.usIssueId !== currentIssueId;
  }
  if (link.deTargets.length === 0) {
    return true;
  }
  return link.deTargets.some((target) => target.id !== currentIssueId);
}

/**
 * Resolves "previous" and "next" reading order links for a given US or DE issue.
 * For DE issues (which may bundle multiple US issues), consecutive US issues
 * contained in the same DE issue are skipped so navigation jumps directly to
 * the previous/next distinct German edition.
 * When a DE issue contains only a part (e.g. 2/3) of a US story, navigation
 * steps through part 1/3 -> 2/3 -> 3/3 before moving to the next US issue.
 */
export function resolveIssueReadingOrderContexts(params: {
  currentIssueId: string;
  us: boolean;
  containedUsIssueIds: Set<string>;
  currentPartByUsIssueId?: Map<string, number>;
  readingOrders: RawReadingOrderInput[];
}): IssueReadingOrderContext[] {
  const {
    currentIssueId,
    us,
    containedUsIssueIds,
    currentPartByUsIssueId,
    readingOrders,
  } = params;
  const contexts: IssueReadingOrderContext[] = [];

  for (const order of readingOrders) {
    const sortedEntries = [...order.entries].sort((a, b) => a.position - b.position);
    if (sortedEntries.length === 0) continue;

    const matchingIndices: number[] = [];
    sortedEntries.forEach((entry, index) => {
      if (containedUsIssueIds.has(entry.fkIssue)) {
        matchingIndices.push(index);
      }
    });

    if (matchingIndices.length === 0) continue;

    const steps: ReadingOrderNavigationStep[] = [];

    for (const matchIdx of matchingIndices) {
      const currentEntry = sortedEntries[matchIdx];
      let previous: ReadingOrderStepLink | null = null;
      const firstPart = !us ? currentPartByUsIssueId?.get(currentEntry.fkIssue) : undefined;
      if (firstPart && firstPart > 1) {
        const earlierPartTargets = currentEntry.deTargets.filter(
          (t) =>
            t.id !== currentIssueId &&
            typeof t.partNumber === "number" &&
            t.partNumber < firstPart,
        );
        if (earlierPartTargets.length > 0) {
          const maxEarlierPart = Math.max(
            ...earlierPartTargets.map((t) => t.partNumber as number),
          );
          previous = toStepLink(
            currentEntry,
            us,
            (t) =>
              t.id !== currentIssueId &&
              (t.partNumber == null || t.partNumber === maxEarlierPart),
          );
        }
      }

      if (!previous && matchIdx > 0) {
        const previousEntry = sortedEntries[matchIdx - 1];
        const picked = pickPartTargets(previousEntry.deTargets, "last");
        const pickedIds = new Set(picked.map((t) => t.id));
        previous = toStepLink(previousEntry, us, (t) => pickedIds.has(t.id));
      }

      let next: ReadingOrderStepLink | null = null;
      const lastPart = !us ? currentPartByUsIssueId?.get(currentEntry.fkIssue) : undefined;
      if (lastPart && lastPart > 0) {
        const laterPartTargets = currentEntry.deTargets.filter(
          (t) =>
            t.id !== currentIssueId &&
            typeof t.partNumber === "number" &&
            t.partNumber > lastPart,
        );
        if (laterPartTargets.length > 0) {
          const minLaterPart = Math.min(
            ...laterPartTargets.map((t) => t.partNumber as number),
          );
          next = toStepLink(
            currentEntry,
            us,
            (t) =>
              t.id !== currentIssueId &&
              (t.partNumber == null || t.partNumber === minLaterPart),
          );
        }
      }

      if (!next && matchIdx + 1 < sortedEntries.length) {
        const nextEntry = sortedEntries[matchIdx + 1];
        const picked = pickPartTargets(nextEntry.deTargets, "first");
        const pickedIds = new Set(picked.map((t) => t.id));
        next = toStepLink(nextEntry, us, (t) => pickedIds.has(t.id));
      }

      if (!previous && !next) continue;

      steps.push({
        currentUsLabel: currentEntry.usLabel,
        currentPosition: currentEntry.position,
        previous,
        next,
      });
    }

    if (steps.length === 0) continue;

    const hasAnyExternalTarget = steps.some(
      (step) =>
        hasExternalLinkTarget(step.previous, currentIssueId, us) ||
        hasExternalLinkTarget(step.next, currentIssueId, us),
    );
    if (!hasAnyExternalTarget) continue;

    contexts.push({
      readingOrderId: order.readingOrderId,
      title: order.title,
      slug: order.slug,
      arcType: order.arcType ?? null,
      currentUsLabel: steps[0].currentUsLabel,
      currentPosition: steps[0].currentPosition,
      totalEntries: sortedEntries.length,
      steps,
      previous: steps[0].previous,
      next: steps[steps.length - 1].next,
    });
  }

  return contexts;
}

/**
 * Generates deterministic mock Reading Order contexts so the UI can be previewed
 * before real reading_order rows are imported into the database.
 */
export function buildMockReadingOrderContexts(params: {
  us: boolean;
  currentIssueLabel: string;
}): IssueReadingOrderContext[] {
  const { us } = params;

  const previous = {
    usIssueId: "mock-us-2",
    usLabel: "Amazing Spider-Man (1963) #532",
    usUrl: "/us/marvel/amazing-spider-man-1963-vol1/532",
    position: 2,
    deTargets: us
      ? []
      : [
          {
            id: "mock-de-2",
            label: "Spider-Man (2004) #32",
            url: "/de/panini/spider-man-2004-vol1/32",
            format: "Heft",
            collected: true,
          },
        ],
  };

  const next = {
    usIssueId: "mock-us-4",
    usLabel: "Civil War (2006) #2",
    usUrl: "/us/marvel/civil-war-2006-vol1/2",
    position: 4,
    deTargets: us
      ? []
      : [
          {
            id: "mock-de-4",
            label: "Civil War (2007) #2",
            url: "/de/panini/civil-war-2007-vol1/2",
            format: "Heft",
            collected: false,
          },
          {
            id: "mock-de-4-megaband",
            label: "Marvel Exklusiv (1998) #71",
            url: "/de/panini/marvel-exklusiv-1998-vol1/71",
            format: "Paperback",
            collected: true,
          },
        ],
  };

  return [
    {
      readingOrderId: "mock-civil-war",
      title: "Civil War",
      slug: "civil-war",
      arcType: "EVENT",
      currentPosition: 3,
      totalEntries: 7,
      isMock: true,
      steps: [
        {
          currentUsLabel: "Civil War (2006) #1",
          currentPosition: 3,
          previous,
          next,
        },
      ],
      previous,
      next,
    },
  ];
}
