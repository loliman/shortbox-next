import {
  loadAllArcsWithUsIssues,
  upsertSyncedReadingOrder,
} from "../lib/server/reading-order-sync";

export interface SyncReadingOrdersReport {
  dryRun: boolean;
  arcsFound: number;
  arcsSynced: number;
  entriesSynced: number;
  skippedSingleIssueArcs: number;
}

export function buildArcSlug(title: string, arcId: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${base || "arc"}-${arcId}`;
}

export function sortArcIssuesChronologically<
  T extends {
    id: string;
    releaseDateMs: number | null;
    startYear: number;
    numberNumeric: number;
  },
>(issues: T[]): T[] {
  return [...issues].sort((a, b) => {
    if (
      a.releaseDateMs !== null &&
      b.releaseDateMs !== null &&
      a.releaseDateMs !== b.releaseDateMs
    ) {
      return a.releaseDateMs - b.releaseDateMs;
    }
    if (a.startYear !== b.startYear) return a.startYear - b.startYear;
    if (a.numberNumeric !== b.numberNumeric) return a.numberNumeric - b.numberNumeric;
    return Number(a.id) - Number(b.id);
  });
}

export async function runSyncReadingOrders(params?: {
  dryRun?: boolean;
}): Promise<SyncReadingOrdersReport> {
  const dryRun = Boolean(params?.dryRun);
  const arcs = await loadAllArcsWithUsIssues();

  let arcsSynced = 0;
  let entriesSynced = 0;
  let skippedSingleIssueArcs = 0;

  for (const arc of arcs) {
    const sorted = sortArcIssuesChronologically(arc.issues);
    const uniqueIds = Array.from(new Set(sorted.map((iss) => iss.id)));

    if (uniqueIds.length < 2) {
      skippedSingleIssueArcs += 1;
      continue;
    }

    arcsSynced += 1;
    entriesSynced += uniqueIds.length;

    if (dryRun) continue;

    await upsertSyncedReadingOrder({
      title: arc.title,
      slug: buildArcSlug(arc.title, arc.id),
      source: "marvel.fandom.com",
      sourceUrl: "",
      fkArc: arc.id,
      issueIds: uniqueIds,
    });
  }

  return {
    dryRun,
    arcsFound: arcs.length,
    arcsSynced,
    entriesSynced,
    skippedSingleIssueArcs,
  };
}
