import "server-only";

import { unstable_cache } from "next/cache";
import type { Filter } from "../../types/query-data";
import { Prisma } from "@prisma/client";
import { prisma } from "../prisma/client";
import type { LayoutRouteData } from "../../types/route-ui";
import { NAVIGATION_CACHE_TAG } from "../cache-tags";
import { resolveFilterState } from "./filter-read";
import { compareIssueNumber, compareIssueVariants } from "./issue-read-shared";
import { readNavOpenStateFromQuery } from "../routes/nav-open-state";
import { matchesSeriesSelectionBySlug } from "./series-selection";
import { slugify } from "../slug-builder";
import { compareSeriesTitle } from "../../util/sort";
import {
  getNavigationSeriesKey,
  matchesNavigationSeriesKey,
  parseNavigationSeriesKey,
} from "./navigation-key";
import {
  pickNavigationIssuePreviewVariant,
  serializeNavigationComicGuideId,
} from "./navigation-issue-preview";
import {
  resolveNavigationPreloadOptions,
  type NavigationPreloadOptions,
} from "./navigation-preload";

type NavigationScope = {
  us: boolean;
  filteredIssueIds?: bigint[] | null;
  directIssueWhere?: Prisma.IssueWhereInput | null;
};

export type NavigationIssuesScope = NavigationScope & {
  publisher: string;
  series: string;
  volume: number;
  startyear?: number | null;
};

export function toJsonOrNull(value: unknown) {
  if (value === null || value === undefined) return null;

  return JSON.stringify(value, (_, currentValue) =>
    typeof currentValue === "bigint" ? currentValue.toString() : currentValue
  );
}

function parseFilteredIssueIds(filteredIssueIdsJson: string | null) {
  if (!filteredIssueIdsJson) return null;
  return (JSON.parse(filteredIssueIdsJson) as Array<string | number>).map(BigInt);
}

export async function readNavigationPublishers(scope: NavigationScope) {
  let publisherScopeFilter: Prisma.PublisherWhereInput = {
    series: {
      some: {},
    },
  };
  if (scope.directIssueWhere) {
    publisherScopeFilter = {
      series: {
        some: {
          issues: {
            some: scope.directIssueWhere,
          },
        },
      },
    };
  } else if (scope.filteredIssueIds) {
    publisherScopeFilter = {
      series: {
        some: {
          issues: {
            some: {
              id: {
                in: scope.filteredIssueIds,
              },
            },
          },
        },
      },
    };
  }

  const publishers = await prisma.publisher.findMany({
    where: {
      original: scope.us,
      ...publisherScopeFilter,
    },
    orderBy: [{ name: "asc" }],
  });

  return publishers.map((publisher) => ({
    id: String(publisher.id),
    name: publisher.name,
    us: publisher.original,
  }));
}

const readNavigationPublishersCached = unstable_cache(
  async (
    us: boolean,
    directIssueWhereJson: string | null,
    filteredIssueIdsJson: string | null
  ) => {
    return readNavigationPublishers({
      us,
      directIssueWhere: directIssueWhereJson
        ? (JSON.parse(directIssueWhereJson) as Prisma.IssueWhereInput)
        : null,
      filteredIssueIds: parseFilteredIssueIds(filteredIssueIdsJson),
    });
  },
  ["navigation-publishers"],
  { revalidate: 300, tags: [NAVIGATION_CACHE_TAG] }
);

function resolveSeriesNode(
  seriesNodes: Awaited<ReturnType<typeof readNavigationSeries>>,
  selection: {
    publisher?: string | null;
    series?: string | null;
    volume?: number | null;
    startyear?: number | null;
    us: boolean;
  }
) {
  return seriesNodes.find((seriesNode) =>
    matchesSeriesSelectionBySlug(seriesNode, {
      us: selection.us,
      publisher: selection.publisher ?? "",
      series: selection.series ?? "",
      volume: Number(selection.volume || 0),
      startyear: Number(selection.startyear || 0) || undefined,
    })
  );
}

export async function readNavigationSeries(scope: NavigationScope & { publisher: string }) {
  let seriesScopeFilter: Prisma.SeriesWhereInput = {};
  if (scope.directIssueWhere) {
    seriesScopeFilter = {
      issues: {
        some: scope.directIssueWhere,
      },
    };
  } else if (scope.filteredIssueIds) {
    seriesScopeFilter = {
      issues: {
        some: {
          id: {
            in: scope.filteredIssueIds,
          },
        },
      },
    };
  }

  const series = await prisma.series.findMany({
    where: {
      publisher: {
        name: scope.publisher,
        original: scope.us,
      },
      ...seriesScopeFilter,
    },
    orderBy: [{ title: "asc" }, { volume: "asc" }, { startYear: "asc" }, { id: "asc" }],
    include: {
      publisher: true,
    },
  });

  return series
    .map((entry) => ({
      id: String(entry.id),
      title: entry.title || "",
      volume: Number(entry.volume),
      startyear: Number(entry.startYear),
      endyear: entry.endYear === null ? null : Number(entry.endYear),
      publisher: entry.publisher
        ? {
            name: entry.publisher.name,
            us: entry.publisher.original,
          }
        : null,
    }))
    .sort((a, b) => {
      const titleCmp = compareSeriesTitle(a.title, b.title);
      if (titleCmp !== 0) return titleCmp;
      // Stable secondary sort by volume then id (matches DB orderBy)
      if (a.volume !== b.volume) return a.volume - b.volume;
      return Number(a.id) - Number(b.id);
    });
}

const readNavigationSeriesCached = unstable_cache(
  async (
    us: boolean,
    publisher: string,
    directIssueWhereJson: string | null,
    filteredIssueIdsJson: string | null
  ) => {
    return readNavigationSeries({
      us,
      publisher,
      directIssueWhere: directIssueWhereJson
        ? (JSON.parse(directIssueWhereJson) as Prisma.IssueWhereInput)
        : null,
      filteredIssueIds: parseFilteredIssueIds(filteredIssueIdsJson),
    });
  },
  ["navigation-series"],
  { revalidate: 300, tags: [NAVIGATION_CACHE_TAG] }
);

export async function readAllNavigationSeries(scope: NavigationScope) {
  let seriesScopeFilter: Prisma.SeriesWhereInput = {};
  if (scope.directIssueWhere) {
    seriesScopeFilter = {
      issues: {
        some: scope.directIssueWhere,
      },
    };
  } else if (scope.filteredIssueIds) {
    seriesScopeFilter = {
      issues: {
        some: {
          id: {
            in: scope.filteredIssueIds,
          },
        },
      },
    };
  }

  const series = await prisma.series.findMany({
    where: {
      publisher: {
        original: scope.us,
      },
      ...seriesScopeFilter,
    },
    orderBy: [{ title: "asc" }, { volume: "asc" }, { startYear: "asc" }, { id: "asc" }],
    include: {
      publisher: true,
    },
  });

  return series
    .map((entry) => ({
      id: String(entry.id),
      title: entry.title || "",
      volume: Number(entry.volume),
      startyear: Number(entry.startYear),
      endyear: entry.endYear === null ? null : Number(entry.endYear),
      publisher: entry.publisher
        ? {
            name: entry.publisher.name,
            us: entry.publisher.original,
          }
        : null,
    }))
    .sort((a, b) => {
      const titleCmp = compareSeriesTitle(a.title, b.title);
      if (titleCmp !== 0) return titleCmp;
      if (a.volume !== b.volume) return a.volume - b.volume;
      return Number(a.id) - Number(b.id);
    });
}

export const readAllNavigationSeriesCached = unstable_cache(
  async (
    us: boolean,
    directIssueWhereJson: string | null,
    filteredIssueIdsJson: string | null
  ) => {
    return readAllNavigationSeries({
      us,
      directIssueWhere: directIssueWhereJson
        ? (JSON.parse(directIssueWhereJson) as Prisma.IssueWhereInput)
        : null,
      filteredIssueIds: parseFilteredIssueIds(filteredIssueIdsJson),
    });
  },
  ["navigation-all-series"],
  { revalidate: 300, tags: [NAVIGATION_CACHE_TAG] }
);

export async function readNavigationIssues(scope: NavigationIssuesScope) {
  const filteredIssueWhere = scope.filteredIssueIds
    ? {
        id: {
          in: scope.filteredIssueIds,
        },
      }
    : undefined;
  const issues = await prisma.issue.findMany({
    where: {
      ...scope.directIssueWhere,
      ...filteredIssueWhere,
      series: {
        title: scope.series,
        volume: scope.volume,
        ...(Number(scope.startyear || 0) > 0 ? { startYear: { in: [BigInt(Number(scope.startyear)), 0n] } } : {}),
        publisher: {
          name: scope.publisher,
          original: scope.us,
        },
      },
    },
    orderBy: [{ number: "asc" }, { id: "asc" }],
    include: {
      series: {
        include: {
          publisher: true,
        },
      },
      variants: {
        orderBy: [{ format: "asc" }, { variantLabel: "asc" }, { id: "asc" }],
        include: {
          covers: {
            orderBy: [{ number: "asc" }, { id: "asc" }],
            take: 1,
          },
        },
      },
    },
  });

  // Issues are now unique per (series, number) – sort by number only
  return [...issues]
    .sort((left, right) => compareIssueNumber(left.number, right.number))
    .map((issue) => {
      const preferredVariant = [...issue.variants].sort(compareIssueVariants)[0] ?? null;
      const previewVariant = pickNavigationIssuePreviewVariant(issue.variants) ?? preferredVariant;
      const variants = issue.variants.map((variant) => ({
        id: String(variant.id),
        collected: variant.collected ?? null,
        format: variant.format || null,
        variant: variant.variantLabel || null,
      }));

      return {
        id: String(issue.id),
        comicguideid: serializeNavigationComicGuideId(previewVariant?.comicGuideId),
        number: issue.number,
        legacy_number: issue.legacyNumber || null,
        title: issue.title || null,
        format: preferredVariant?.format || null,
        variant: preferredVariant?.variantLabel || null,
        collected: issue.variants.some((v) => v.collected === true) || null,
        cover: previewVariant?.covers?.[0]
          ? {
              url: previewVariant.covers[0].url || null,
            }
          : null,
        variants,
        series: issue.series
          ? {
              title: issue.series.title || "",
              volume: Number(issue.series.volume),
              startyear: Number(issue.series.startYear),
              endyear: issue.series.endYear === null ? null : Number(issue.series.endYear),
              publisher: issue.series.publisher
                ? {
                    name: issue.series.publisher.name,
                    us: issue.series.publisher.original,
                  }
                : null,
            }
          : null,
      };
    });
}

const readNavigationIssuesCached = unstable_cache(
  async (
    us: boolean,
    publisher: string,
    series: string,
    volume: number,
    startyear: number | null,
    directIssueWhereJson: string | null,
    filteredIssueIdsJson: string | null
  ) => {
    return readNavigationIssues({
      us,
      publisher,
      series,
      volume,
      startyear,
      directIssueWhere: directIssueWhereJson
        ? (JSON.parse(directIssueWhereJson) as Prisma.IssueWhereInput)
        : null,
      filteredIssueIds: parseFilteredIssueIds(filteredIssueIdsJson),
    });
  },
  ["navigation-issues"],
  { revalidate: 300, tags: [NAVIGATION_CACHE_TAG] }
);

export type InitialNavigationData = {
  initialPublisherNodes: Awaited<ReturnType<typeof readNavigationPublishers>>;
  initialSeriesNodesByPublisher?: Record<string, Awaited<ReturnType<typeof readNavigationSeries>>>;
  initialIssueNodesBySeriesKey?: Record<string, Awaited<ReturnType<typeof readNavigationIssues>>>;
  initialFilterCount?: number;
};

type ExpandedSeriesInput = {
  publisher: string;
  series: string;
  volume: number;
  startyear?: number | null;
};

type SelectedSeriesInput =
  | NonNullable<LayoutRouteData["selected"]["series"]>
  | NonNullable<NonNullable<LayoutRouteData["selected"]["issue"]>["series"]>;

function resolveSelectedPublisherName(
  publishers: Awaited<ReturnType<typeof readNavigationPublishers>>,
  selectedPublisherName: string
) {
  if (!selectedPublisherName) return "";
  return (
    publishers.find((publisherNode) => slugify(publisherNode.name || "") === slugify(selectedPublisherName))
      ?.name || selectedPublisherName
  );
}

async function preloadSeriesNodesByPublisher(input: {
  preloadSeriesNodes: boolean;
  publishersToExpand: Set<string>;
  existingSeriesNodesByPublisher: Record<string, Awaited<ReturnType<typeof readNavigationSeries>>>;
  us: boolean;
  directIssueWhereJson: string | null;
  filteredIssueIdsJson: string | null;
}) {
  if (!input.preloadSeriesNodes) return input.existingSeriesNodesByPublisher;

  const initialSeriesEntries = await Promise.all(
    Array.from(input.publishersToExpand).map(async (publisherName) => [
      publisherName,
      await readNavigationSeriesCached(
        input.us,
        publisherName,
        input.directIssueWhereJson,
        input.filteredIssueIdsJson
      ),
    ] as const)
  );

  for (const [publisherName, seriesNodes] of initialSeriesEntries) {
    input.existingSeriesNodesByPublisher[publisherName] = seriesNodes;
  }

  return input.existingSeriesNodesByPublisher;
}

function addSelectedSeriesToExpand(input: {
  preloadSeriesNodes: boolean;
  selectedSeries: SelectedSeriesInput | null;
  resolvedSelectedPublisherName: string;
  initialSeriesNodesByPublisher: Record<string, Awaited<ReturnType<typeof readNavigationSeries>>>;
  us: boolean;
  seriesToExpand: Map<string, ExpandedSeriesInput>;
}) {
  const { preloadSeriesNodes, selectedSeries, resolvedSelectedPublisherName } = input;
  if (!preloadSeriesNodes || !(resolvedSelectedPublisherName || selectedSeries?.publisher?.name) || !selectedSeries?.title) {
    return;
  }

  const matchingSelectedSeriesNode = resolveSeriesNode(
    input.initialSeriesNodesByPublisher[resolvedSelectedPublisherName || selectedSeries?.publisher?.name || ""] || [],
    {
      publisher: resolvedSelectedPublisherName || selectedSeries?.publisher?.name,
      series: selectedSeries.title,
      volume: Number(selectedSeries.volume || 0),
      startyear: Number(selectedSeries.startyear || 0) || undefined,
      us: input.us,
    }
  );

  const effectiveSelectedSeries = matchingSelectedSeriesNode
    ? {
        publisher:
          matchingSelectedSeriesNode.publisher?.name ||
          resolvedSelectedPublisherName ||
          selectedSeries?.publisher?.name ||
          "",
        series: matchingSelectedSeriesNode.title || selectedSeries.title,
        volume: Number(matchingSelectedSeriesNode.volume || selectedSeries.volume || 0),
        startyear: Number(matchingSelectedSeriesNode.startyear || selectedSeries.startyear || 0) || undefined,
      }
    : {
        publisher: resolvedSelectedPublisherName || selectedSeries?.publisher?.name || "",
        series: selectedSeries.title,
        volume: Number(selectedSeries.volume || 0),
        startyear: Number(selectedSeries.startyear || 0) || undefined,
      };

  input.seriesToExpand.set(
    getNavigationSeriesKey({
      publisher: effectiveSelectedSeries.publisher,
      title: effectiveSelectedSeries.series,
      volume: effectiveSelectedSeries.volume,
      startyear: effectiveSelectedSeries.startyear,
    }),
    effectiveSelectedSeries
  );
}

async function addOpenSeriesToExpand(input: {
  preloadSeriesNodes: boolean;
  openSeriesKeys: string[];
  publishers: Awaited<ReturnType<typeof readNavigationPublishers>>;
  publishersToExpand: Set<string>;
  initialSeriesNodesByPublisher: Record<string, Awaited<ReturnType<typeof readNavigationSeries>>>;
  us: boolean;
  directIssueWhereJson: string | null;
  filteredIssueIdsJson: string | null;
  seriesToExpand: Map<string, ExpandedSeriesInput>;
}) {
  for (const openSeriesKey of input.preloadSeriesNodes ? input.openSeriesKeys : []) {
    const parsedSeriesKey = parseNavigationSeriesKey(openSeriesKey);
    const volume = Number(parsedSeriesKey?.volume || "0");
    const publisherSlug = parsedSeriesKey?.publisher || "";

    if (!publisherSlug || volume <= 0) continue;

    const matchingPublisher = input.publishers.find(
      (publisherNode) => slugify(publisherNode.name || "") === publisherSlug
    );
    const publisherName = matchingPublisher?.name || "";
    if (!publisherName) continue;

    input.publishersToExpand.add(publisherName);
    if (!input.initialSeriesNodesByPublisher[publisherName]) {
      input.initialSeriesNodesByPublisher[publisherName] = await readNavigationSeriesCached(
        input.us,
        publisherName,
        input.directIssueWhereJson,
        input.filteredIssueIdsJson
      );
    }

    const matchingSeriesNode = (input.initialSeriesNodesByPublisher[publisherName] || []).find(
      (seriesNode) =>
        matchesNavigationSeriesKey(openSeriesKey, {
          publisher: seriesNode.publisher?.name,
          title: seriesNode.title,
          volume: seriesNode.volume,
          startyear: seriesNode.startyear,
        })
    );
    if (!matchingSeriesNode?.title) continue;

    const resolvedSeriesKey = getNavigationSeriesKey({
      publisher: matchingSeriesNode.publisher?.name,
      title: matchingSeriesNode.title,
      volume: matchingSeriesNode.volume,
      startyear: matchingSeriesNode.startyear,
    });

    input.seriesToExpand.set(resolvedSeriesKey, {
      publisher: publisherName,
      series: matchingSeriesNode.title,
      volume: Number(matchingSeriesNode.volume || volume),
      startyear: Number(matchingSeriesNode.startyear || 0) || undefined,
    });
  }
}

async function preloadIssueNodesBySeriesKey(input: {
  preloadSeriesNodes: boolean;
  preloadIssueNodes: boolean;
  seriesToExpand: Map<string, ExpandedSeriesInput>;
  us: boolean;
  directIssueWhereJson: string | null;
  filteredIssueIdsJson: string | null;
}) {
  const initialIssueNodesBySeriesKey: Record<
    string,
    Awaited<ReturnType<typeof readNavigationIssues>>
  > = {};

  if (!input.preloadSeriesNodes || !input.preloadIssueNodes) return initialIssueNodesBySeriesKey;

  const initialIssueEntries = await Promise.all(
    Array.from(input.seriesToExpand.entries()).map(async ([seriesKey, seriesInput]) => [
      seriesKey,
      await readNavigationIssuesCached(
        input.us,
        seriesInput.publisher,
        seriesInput.series,
        seriesInput.volume,
        seriesInput.startyear ?? null,
        input.directIssueWhereJson,
        input.filteredIssueIdsJson
      ),
    ] as const)
  );

  for (const [seriesKey, issueNodes] of initialIssueEntries) {
    initialIssueNodesBySeriesKey[seriesKey] = issueNodes;
  }

  return initialIssueNodesBySeriesKey;
}

export async function readNavigationFilterState(rawFilter: string | null | undefined, us: boolean) {
  const normalizedFilter = typeof rawFilter === "string" ? rawFilter.trim() : "";
  if (!normalizedFilter) {
    return {
      filteredIssueIds: null as bigint[] | null,
      directIssueWhere: null as Prisma.IssueWhereInput | null,
      initialFilterCount: undefined as number | undefined,
    };
  }

  try {
    const parsedFilter = JSON.parse(normalizedFilter) as Filter;
    parsedFilter.us = us;
    const resolved = await resolveFilterState(parsedFilter);

    return {
      directIssueWhere: resolved.directIssueWhere,
      filteredIssueIds: resolved.filteredIssueIdsBigInt,
      initialFilterCount: resolved.initialFilterCount,
    };
  } catch {
    return {
      filteredIssueIds: [] as bigint[],
      directIssueWhere: null as Prisma.IssueWhereInput | null,
      initialFilterCount: 0,
    };
  }
}

export async function readInitialNavigationData(
  input: Pick<LayoutRouteData, "query" | "selected" | "us"> & {
    loggedIn?: boolean;
    preload?: NavigationPreloadOptions;
  }
): Promise<InitialNavigationData> {
  const preloadOptions = resolveNavigationPreloadOptions(input.preload);
  const preloadSeriesNodes = preloadOptions.seriesNodes;
  const preloadIssueNodes = preloadOptions.issueNodes;
  const navigationFilterState = await readNavigationFilterState(
    typeof input.query?.filter === "string" ? input.query.filter : null,
    input.us
  );
  const selectedPublisherName =
    input.selected.publisher?.name ||
    input.selected.series?.publisher?.name ||
    input.selected.issue?.series?.publisher?.name ||
    "";
  const selectedSeries = input.selected.series || input.selected.issue?.series || null;
  const navOpenState = readNavOpenStateFromQuery(input.query);

  const directIssueWhereJson = toJsonOrNull(navigationFilterState.directIssueWhere);
  const filteredIssueIdsJson = toJsonOrNull(navigationFilterState.filteredIssueIds);
  const publishers = await readNavigationPublishersCached(
    input.us,
    directIssueWhereJson,
    filteredIssueIdsJson
  );
  const resolvedSelectedPublisherName = resolveSelectedPublisherName(publishers, selectedPublisherName);

  const publishersToExpand = new Set<string>();
  if (resolvedSelectedPublisherName) publishersToExpand.add(resolvedSelectedPublisherName);
  for (const publisherName of navOpenState.publishers) {
    publishersToExpand.add(publisherName);
  }

  const initialSeriesNodesByPublisher: Record<string, Awaited<ReturnType<typeof readNavigationSeries>>> = {};
  await preloadSeriesNodesByPublisher({
    preloadSeriesNodes,
    publishersToExpand,
    existingSeriesNodesByPublisher: initialSeriesNodesByPublisher,
    us: input.us,
    directIssueWhereJson,
    filteredIssueIdsJson,
  });

  const seriesToExpand = new Map<string, ExpandedSeriesInput>();
  addSelectedSeriesToExpand({
    preloadSeriesNodes,
    selectedSeries,
    resolvedSelectedPublisherName,
    initialSeriesNodesByPublisher,
    us: input.us,
    seriesToExpand,
  });
  await addOpenSeriesToExpand({
    preloadSeriesNodes,
    openSeriesKeys: navOpenState.series,
    publishers,
    publishersToExpand,
    initialSeriesNodesByPublisher,
    us: input.us,
    directIssueWhereJson,
    filteredIssueIdsJson,
    seriesToExpand,
  });

  const initialIssueNodesBySeriesKey = await preloadIssueNodesBySeriesKey({
    preloadSeriesNodes,
    preloadIssueNodes,
    seriesToExpand,
    us: input.us,
    directIssueWhereJson,
    filteredIssueIdsJson,
  });

  return {
    initialPublisherNodes: publishers,
    initialSeriesNodesByPublisher:
      Object.keys(initialSeriesNodesByPublisher).length > 0 ? initialSeriesNodesByPublisher : undefined,
    initialIssueNodesBySeriesKey:
      Object.keys(initialIssueNodesBySeriesKey).length > 0 ? initialIssueNodesBySeriesKey : undefined,
    initialFilterCount: navigationFilterState.initialFilterCount,
  };
}
