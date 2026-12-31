import {
  crawlIssue,
  crawlSeries,
  fetchWikiPageInfosByIds,
  fetchWikiPageInfosByTitles,
} from "../lib/server/marvel-crawler";
import {
  buildIssuePageTitle,
  buildSeriesPageTitle,
  normalizeWikiTitleForComparison,
  parseIssuePageTitle,
  parseSeriesPageTitle,
} from "../lib/server/marvel-crawler-parse";
import type { CrawledIssue, CrawledSeries, WikiPageInfo } from "../lib/server/marvel-crawler-types";
import {
  computeUsWikiIssueDiffs,
  computeUsWikiSeriesDiffs,
  type WikiFieldDiff,
} from "./us-wiki-diff";
import {
  loadLocalUsIssueSnapshot,
  loadLocalUsSeriesSnapshot,
} from "../lib/server/us-wiki-snapshot";
import {
  countUnlinkedUsEntities,
  createWikiChangeRequestIfNew,
  findDuplicateWikiIssues,
  findDuplicateWikiSeries,
  findFirstIssueIdForSeries,
  loadTrackedUsIssues,
  loadTrackedUsSeries,
  loadUnlinkedUsIssues,
  loadUnlinkedUsSeries,
  touchIssuesWikiCheckedAt,
  touchSeriesWikiCheckedAt,
  updateIssueWikiSyncState,
  updateSeriesWikiSyncState,
  type DuplicateWikiGroup,
} from "../lib/server/us-wiki-sync";

export type WikiSyncDiffKind =
  | "unchanged"
  | "renamed"
  | "content_changed"
  | "missing";

export type WikiWatchdogFinding = {
  entityType: "SERIES" | "ISSUE";
  entityId: string;
  label: string;
  wikiPageId: number;
  kind: Exclude<WikiSyncDiffKind, "unchanged">;
  localWikiTitle: string | null;
  fandomWikiTitle: string | null;
  localWikiRevId: number | null;
  fandomWikiRevId: number | null;
  diffs?: WikiFieldDiff[];
};

export interface UsWikiWatchdogReport {
  dryRun: boolean;
  batchSize: number;
  totalUnlinkedSeriesBefore: number;
  totalUnlinkedIssuesBefore: number;
  seriesBackfilled: number;
  seriesBackfillMissing: number;
  issuesBackfilled: number;
  issuesBackfillMissing: number;
  seriesChecked: number;
  issuesChecked: number;
  unchangedCount: number;
  renamedCount: number;
  contentChangedCount: number;
  missingCount: number;
  changeRequestsCreated: number;
  duplicateSeries: DuplicateWikiGroup[];
  duplicateIssues: DuplicateWikiGroup[];
  findings: WikiWatchdogFinding[];
}

/**
 * Pure classification of a tracked local Wiki entity against remote MediaWiki page info.
 * Compares both the stored `wikiTitle` and the current local DB title (`expectedLocalTitle`)
 * so historical renames/moves are detected even after initial backfill.
 */
export function classifyWikiSyncDiff(
  local: {
    wikiTitle: string | null;
    wikiRevId: number | null;
    expectedLocalTitle?: string | null;
  },
  remote: WikiPageInfo | undefined,
): WikiSyncDiffKind {
  if (!remote || remote.missing) {
    return "missing";
  }

  const remoteTitle = remote.title ?? "";
  const localTitle = local.wikiTitle ?? "";
  const expectedTitle = local.expectedLocalTitle ?? "";

  if (
    remoteTitle !== "" &&
    ((localTitle !== "" &&
      normalizeWikiTitleForComparison(localTitle) !==
        normalizeWikiTitleForComparison(remoteTitle)) ||
      (localTitle === "" &&
        expectedTitle !== "" &&
        normalizeWikiTitleForComparison(expectedTitle) !==
          normalizeWikiTitleForComparison(remoteTitle)))
  ) {
    return "renamed";
  }

  if (
    local.wikiRevId != null &&
    typeof remote.revId === "number" &&
    local.wikiRevId !== remote.revId
  ) {
    return "content_changed";
  }

  if (localTitle === "" && remoteTitle !== "") {
    return "renamed";
  }

  return "unchanged";
}

export function resolveFindingLocalWikiTitle(
  kind: Exclude<WikiSyncDiffKind, "unchanged">,
  storedWikiTitle: string | null,
  expectedLocalTitle: string | null,
  remoteTitle: string | null
): string | null {
  const chosen =
    kind === "renamed" &&
    expectedLocalTitle &&
    storedWikiTitle &&
    remoteTitle &&
    normalizeWikiTitleForComparison(storedWikiTitle) ===
      normalizeWikiTitleForComparison(remoteTitle)
      ? expectedLocalTitle
      : (storedWikiTitle ?? expectedLocalTitle);
  return chosen ? chosen.replaceAll("_", " ") : null;
}

const DEFAULT_WATCHDOG_BATCH_SIZE = 30000;
const MAX_WATCHDOG_BATCH_SIZE = 50000;
const DB_CHUNK_SIZE = 500;

export async function runUsWikiWatchdog(params?: {
  dryRun?: boolean;
  batchSize?: number;
}): Promise<UsWikiWatchdogReport> {
  const dryRun = Boolean(params?.dryRun);
  const batchSize =
    typeof params?.batchSize === "number" && params.batchSize > 0
      ? Math.min(params.batchSize, MAX_WATCHDOG_BATCH_SIZE)
      : DEFAULT_WATCHDOG_BATCH_SIZE;

  const now = new Date();
  const findings: WikiWatchdogFinding[] = [];
  const unlinkedCounts = await countUnlinkedUsEntities();

  let seriesBackfilled = 0;
  let seriesBackfillMissing = 0;
  let issuesBackfilled = 0;
  let issuesBackfillMissing = 0;
  let seriesChecked = 0;
  let issuesChecked = 0;
  let unchangedCount = 0;
  let renamedCount = 0;
  let contentChangedCount = 0;
  let missingCount = 0;
  let changeRequestsCreated = 0;

  // 1. Backfill unlinked US Series in cursor-paginated chunks
  let seriesBackfillCursor: bigint | undefined;
  let remainingSeriesBackfill = batchSize;
  while (remainingSeriesBackfill > 0) {
    const chunk = await loadUnlinkedUsSeries(
      Math.min(DB_CHUNK_SIZE, remainingSeriesBackfill),
      seriesBackfillCursor,
    );
    if (chunk.length === 0) break;
    seriesBackfillCursor = chunk[chunk.length - 1].id;
    remainingSeriesBackfill -= chunk.length;

    const titleBySeriesId = new Map<bigint, string>();
    for (const s of chunk) {
      if (!s.title || s.volume <= 0) continue;
      titleBySeriesId.set(s.id, buildSeriesPageTitle(s.title, s.volume));
    }
    const infoByTitle = await fetchWikiPageInfosByTitles(Array.from(titleBySeriesId.values()));

    for (const s of chunk) {
      const requested = titleBySeriesId.get(s.id);
      if (!requested) continue;
      const info = infoByTitle.get(requested);
      if (!info || info.missing || typeof info.pageId !== "number") {
        seriesBackfillMissing += 1;
        continue;
      }
      seriesBackfilled += 1;
      const resolvedTitle = info.title ?? requested;
      if (
        normalizeWikiTitleForComparison(requested) !==
        normalizeWikiTitleForComparison(resolvedTitle)
      ) {
        renamedCount += 1;
        const finding: WikiWatchdogFinding = {
          entityType: "SERIES",
          entityId: String(s.id),
          label: `${s.title} (Vol. ${s.volume})`,
          wikiPageId: info.pageId,
          kind: "renamed",
          localWikiTitle: requested.replaceAll("_", " "),
          fandomWikiTitle: resolvedTitle,
          localWikiRevId: null,
          fandomWikiRevId: info.revId ?? null,
        };
        findings.push(finding);
        if (!dryRun) {
          const anchorIssueId = await findFirstIssueIdForSeries(s.id);
          if (anchorIssueId) {
            const created = await createWikiChangeRequestIfNew({
              fkIssue: anchorIssueId,
              type: "SERIES",
              kind: "wiki_renamed",
              payload: {
                seriesId: String(s.id),
                label: finding.label,
                wikiPageId: info.pageId,
                localWikiTitle: finding.localWikiTitle,
                fandomWikiTitle: resolvedTitle,
                localWikiRevId: null,
                fandomWikiRevId: info.revId ?? null,
              },
            });
            if (created) changeRequestsCreated += 1;
          }
        }
      }
      if (!dryRun) {
        await updateSeriesWikiSyncState(s.id, {
          wikiPageId: info.pageId,
          wikiTitle: resolvedTitle,
          wikiRevId: info.revId ?? null,
          wikiCheckedAt: now,
        });
      }
    }
  }

  // 2. Backfill unlinked US Issues in cursor-paginated chunks
  let issueBackfillCursor: bigint | undefined;
  let remainingIssueBackfill = batchSize;
  while (remainingIssueBackfill > 0) {
    const chunk = await loadUnlinkedUsIssues(
      Math.min(DB_CHUNK_SIZE, remainingIssueBackfill),
      issueBackfillCursor,
    );
    if (chunk.length === 0) break;
    issueBackfillCursor = chunk[chunk.length - 1].id;
    remainingIssueBackfill -= chunk.length;

    const titleByIssueId = new Map<bigint, string>();
    for (const iss of chunk) {
      if (!iss.seriesTitle || iss.seriesVolume <= 0 || !iss.number) continue;
      titleByIssueId.set(
        iss.id,
        buildIssuePageTitle(iss.seriesTitle, iss.seriesVolume, iss.number),
      );
    }
    const infoByTitle = await fetchWikiPageInfosByTitles(Array.from(titleByIssueId.values()));

    for (const iss of chunk) {
      const requested = titleByIssueId.get(iss.id);
      if (!requested) continue;
      const info = infoByTitle.get(requested);
      if (!info || info.missing || typeof info.pageId !== "number") {
        issuesBackfillMissing += 1;
        continue;
      }
      issuesBackfilled += 1;
      const resolvedTitle = info.title ?? requested;
      if (
        normalizeWikiTitleForComparison(requested) !==
        normalizeWikiTitleForComparison(resolvedTitle)
      ) {
        renamedCount += 1;
        const finding: WikiWatchdogFinding = {
          entityType: "ISSUE",
          entityId: String(iss.id),
          label: `${iss.seriesTitle} Vol. ${iss.seriesVolume} #${iss.number}`,
          wikiPageId: info.pageId,
          kind: "renamed",
          localWikiTitle: requested.replaceAll("_", " "),
          fandomWikiTitle: resolvedTitle,
          localWikiRevId: null,
          fandomWikiRevId: info.revId ?? null,
        };
        findings.push(finding);
        if (!dryRun) {
          const created = await createWikiChangeRequestIfNew({
            fkIssue: iss.id,
            type: "ISSUE",
            kind: "wiki_renamed",
            payload: {
              issueId: String(iss.id),
              label: finding.label,
              wikiPageId: info.pageId,
              localWikiTitle: finding.localWikiTitle,
              fandomWikiTitle: resolvedTitle,
              localWikiRevId: null,
              fandomWikiRevId: info.revId ?? null,
            },
          });
          if (created) changeRequestsCreated += 1;
        }
      }
      if (!dryRun) {
        await updateIssueWikiSyncState(iss.id, {
          wikiPageId: info.pageId,
          wikiTitle: resolvedTitle,
          wikiRevId: info.revId ?? null,
          wikiCheckedAt: now,
        });
      }
    }
  }

  // 3. Watchdog check on tracked US Series in cursor-paginated chunks
  let trackedSeriesCursor: bigint | undefined;
  let remainingTrackedSeries = batchSize;
  while (remainingTrackedSeries > 0) {
    const chunk = await loadTrackedUsSeries(
      Math.min(DB_CHUNK_SIZE, remainingTrackedSeries),
      trackedSeriesCursor,
    );
    if (chunk.length === 0) break;
    trackedSeriesCursor = chunk[chunk.length - 1].id;
    remainingTrackedSeries -= chunk.length;

    const pageIds = chunk
      .map((s) => s.wikiPageId)
      .filter((id): id is number => typeof id === "number" && id > 0);
    const infoById = await fetchWikiPageInfosByIds(pageIds);
    const touchedIds: bigint[] = [];

    for (const s of chunk) {
      if (!s.wikiPageId) continue;
      seriesChecked += 1;
      touchedIds.push(s.id);
      const remote = infoById.get(s.wikiPageId);
      const expectedLocalTitle =
        s.title && s.volume > 0 ? buildSeriesPageTitle(s.title, s.volume) : null;
      const kind = classifyWikiSyncDiff({ ...s, expectedLocalTitle }, remote);

      if (kind === "unchanged") {
        unchangedCount += 1;
        continue;
      }

      let diffs: WikiFieldDiff[] = [];
      let crawledSeries: CrawledSeries | null = null;
      if ((kind === "renamed" || kind === "content_changed") && remote?.title) {
        try {
          const parsedSeries = parseSeriesPageTitle(remote.title);
          const targetTitle = parsedSeries?.seriesTitle ?? s.title;
          const targetVolume = parsedSeries?.volume ?? s.volume;
          if (targetTitle && targetVolume > 0) {
            crawledSeries = await crawlSeries(targetTitle, targetVolume);
            const localSnapshot = await loadLocalUsSeriesSnapshot(s.id);
            if (localSnapshot) {
              diffs = computeUsWikiSeriesDiffs(localSnapshot, crawledSeries);
            }
          }
        } catch {
          // Keep watchdog resilient if individual page crawl fails
        }
      }

      if (kind === "content_changed" && crawledSeries && diffs.length === 0) {
        unchangedCount += 1;
        if (!dryRun && remote?.revId != null) {
          await updateSeriesWikiSyncState(s.id, {
            wikiRevId: remote.revId,
            wikiCheckedAt: now,
          });
        }
        continue;
      }

      if (kind === "renamed") renamedCount += 1;
      else if (kind === "content_changed") contentChangedCount += 1;
      else missingCount += 1;

      const finding: WikiWatchdogFinding = {
        entityType: "SERIES",
        entityId: String(s.id),
        label: `${s.title} (Vol. ${s.volume})`,
        wikiPageId: s.wikiPageId,
        kind,
        localWikiTitle: resolveFindingLocalWikiTitle(
          kind,
          s.wikiTitle,
          expectedLocalTitle,
          remote?.title ?? null,
        ),
        fandomWikiTitle: remote?.title ?? null,
        localWikiRevId: s.wikiRevId,
        fandomWikiRevId: remote?.revId ?? null,
        ...(diffs.length > 0 ? { diffs } : {}),
      };
      findings.push(finding);

      if (!dryRun) {
        const anchorIssueId = await findFirstIssueIdForSeries(s.id);
        if (anchorIssueId) {
          const created = await createWikiChangeRequestIfNew({
            fkIssue: anchorIssueId,
            type: "SERIES",
            kind: `wiki_${kind}`,
            payload: {
              seriesId: String(s.id),
              label: finding.label,
              wikiPageId: s.wikiPageId,
              localWikiTitle: finding.localWikiTitle,
              fandomWikiTitle: finding.fandomWikiTitle,
              localWikiRevId: finding.localWikiRevId,
              fandomWikiRevId: finding.fandomWikiRevId,
              ...(diffs.length > 0 ? { diffs } : {}),
              ...(crawledSeries ? { crawledSeries } : {}),
            },
          });
          if (created) changeRequestsCreated += 1;
        }
      }
    }

    if (!dryRun) {
      await touchSeriesWikiCheckedAt(touchedIds, now);
    }
  }

  // 4. Watchdog check on tracked US Issues in cursor-paginated chunks
  let trackedIssueCursor: bigint | undefined;
  let remainingTrackedIssues = batchSize;
  while (remainingTrackedIssues > 0) {
    const chunk = await loadTrackedUsIssues(
      Math.min(DB_CHUNK_SIZE, remainingTrackedIssues),
      trackedIssueCursor,
    );
    if (chunk.length === 0) break;
    trackedIssueCursor = chunk[chunk.length - 1].id;
    remainingTrackedIssues -= chunk.length;

    const pageIds = chunk
      .map((iss) => iss.wikiPageId)
      .filter((id): id is number => typeof id === "number" && id > 0);
    const infoById = await fetchWikiPageInfosByIds(pageIds);
    const touchedIds: bigint[] = [];

    for (const iss of chunk) {
      if (!iss.wikiPageId) continue;
      issuesChecked += 1;
      touchedIds.push(iss.id);
      const remote = infoById.get(iss.wikiPageId);
      const expectedLocalTitle =
        iss.seriesTitle && iss.seriesVolume > 0 && iss.number
          ? buildIssuePageTitle(iss.seriesTitle, iss.seriesVolume, iss.number)
          : null;
      const kind = classifyWikiSyncDiff({ ...iss, expectedLocalTitle }, remote);

      if (kind === "unchanged") {
        unchangedCount += 1;
        continue;
      }

      let diffs: WikiFieldDiff[] = [];
      let crawledIssue: CrawledIssue | null = null;
      if ((kind === "renamed" || kind === "content_changed") && remote?.title) {
        try {
          const parsedIssue = parseIssuePageTitle(remote.title);
          const targetSeriesTitle = parsedIssue?.seriesTitle ?? iss.seriesTitle;
          const targetVolume = parsedIssue?.volume ?? iss.seriesVolume;
          const targetNumber = parsedIssue?.issueNumber ?? iss.number;
          if (targetSeriesTitle && targetVolume > 0 && targetNumber) {
            crawledIssue = await crawlIssue(targetSeriesTitle, targetVolume, targetNumber, {
              pageTitleResolution: {
                requestedPageTitle: remote.title,
                resolvedPageTitle: remote.title,
                wikiPageId: remote.pageId,
                wikiRevId: remote.revId,
              },
            });
            const localSnapshot = await loadLocalUsIssueSnapshot(iss.id);
            if (localSnapshot) {
              diffs = computeUsWikiIssueDiffs(localSnapshot, crawledIssue);
            }
          }
        } catch {
          // Keep watchdog resilient if individual page crawl fails
        }
      }

      if (kind === "content_changed" && crawledIssue && diffs.length === 0) {
        unchangedCount += 1;
        if (!dryRun && remote?.revId != null) {
          await updateIssueWikiSyncState(iss.id, {
            wikiRevId: remote.revId,
            wikiCheckedAt: now,
          });
        }
        continue;
      }

      if (kind === "renamed") renamedCount += 1;
      else if (kind === "content_changed") contentChangedCount += 1;
      else missingCount += 1;

      const finding: WikiWatchdogFinding = {
        entityType: "ISSUE",
        entityId: String(iss.id),
        label: `${iss.seriesTitle} Vol. ${iss.seriesVolume} #${iss.number}`,
        wikiPageId: iss.wikiPageId,
        kind,
        localWikiTitle: resolveFindingLocalWikiTitle(
          kind,
          iss.wikiTitle,
          expectedLocalTitle,
          remote?.title ?? null,
        ),
        fandomWikiTitle: remote?.title ?? null,
        localWikiRevId: iss.wikiRevId,
        fandomWikiRevId: remote?.revId ?? null,
        ...(diffs.length > 0 ? { diffs } : {}),
      };
      findings.push(finding);

      if (!dryRun) {
        const created = await createWikiChangeRequestIfNew({
          fkIssue: iss.id,
          type: "ISSUE",
          kind: `wiki_${kind}`,
          payload: {
            issueId: String(iss.id),
            label: finding.label,
            wikiPageId: iss.wikiPageId,
            localWikiTitle: finding.localWikiTitle,
            fandomWikiTitle: finding.fandomWikiTitle,
            localWikiRevId: finding.localWikiRevId,
            fandomWikiRevId: finding.fandomWikiRevId,
            ...(diffs.length > 0 ? { diffs } : {}),
            ...(crawledIssue ? { crawledIssue } : {}),
          },
        });
        if (created) changeRequestsCreated += 1;
      }
    }

    if (!dryRun) {
      await touchIssuesWikiCheckedAt(touchedIds, now);
    }
  }

  // 5. Detect duplicate wikiPageIds in local DB
  const [duplicateSeries, duplicateIssues] = await Promise.all([
    findDuplicateWikiSeries(),
    findDuplicateWikiIssues(),
  ]);

  return {
    dryRun,
    batchSize,
    totalUnlinkedSeriesBefore: unlinkedCounts.series,
    totalUnlinkedIssuesBefore: unlinkedCounts.issues,
    seriesBackfilled,
    seriesBackfillMissing,
    issuesBackfilled,
    issuesBackfillMissing,
    seriesChecked,
    issuesChecked,
    unchangedCount,
    renamedCount,
    contentChangedCount,
    missingCount,
    changeRequestsCreated,
    duplicateSeries,
    duplicateIssues,
    findings,
  };
}
