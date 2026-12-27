import "server-only";

import { prisma } from "../prisma";
import { Prisma } from "@prisma/client";

export type TrackedUsSeriesRow = {
  id: bigint;
  title: string;
  volume: number;
  wikiPageId: number | null;
  wikiTitle: string | null;
  wikiRevId: number | null;
};

export type TrackedUsIssueRow = {
  id: bigint;
  number: string;
  seriesId: bigint;
  seriesTitle: string;
  seriesVolume: number;
  wikiPageId: number | null;
  wikiTitle: string | null;
  wikiRevId: number | null;
};

export type DuplicateWikiGroup = {
  wikiPageId: number;
  wikiTitle: string | null;
  items: Array<{
    id: string;
    label: string;
  }>;
};

export async function countUnlinkedUsEntities(): Promise<{
  series: number;
  issues: number;
}> {
  const [series, issues] = await Promise.all([
    prisma.series.count({
      where: { wikiPageId: null, publisher: { original: true } },
    }),
    prisma.issue.count({
      where: { wikiPageId: null, series: { publisher: { original: true } } },
    }),
  ]);
  return { series, issues };
}

export async function loadUnlinkedUsSeries(
  limit: number,
  afterId?: bigint,
): Promise<TrackedUsSeriesRow[]> {
  const rows = await prisma.series.findMany({
    where: {
      wikiPageId: null,
      publisher: { original: true },
      ...(afterId != null ? { id: { gt: afterId } } : {}),
    },
    orderBy: [{ id: "asc" }],
    take: limit,
    select: {
      id: true,
      title: true,
      volume: true,
      wikiPageId: true,
      wikiTitle: true,
      wikiRevId: true,
    },
  });

  return rows.map((row) => ({
    id: row.id,
    title: row.title ?? "",
    volume: Number(row.volume),
    wikiPageId: row.wikiPageId != null ? Number(row.wikiPageId) : null,
    wikiTitle: row.wikiTitle,
    wikiRevId: row.wikiRevId != null ? Number(row.wikiRevId) : null,
  }));
}

export async function loadTrackedUsSeries(
  limit: number,
  afterId?: bigint,
): Promise<TrackedUsSeriesRow[]> {
  const rows = await prisma.series.findMany({
    where: {
      wikiPageId: { not: null },
      publisher: { original: true },
      ...(afterId != null ? { id: { gt: afterId } } : {}),
    },
    orderBy: [{ id: "asc" }],
    take: limit,
    select: {
      id: true,
      title: true,
      volume: true,
      wikiPageId: true,
      wikiTitle: true,
      wikiRevId: true,
    },
  });

  return rows.map((row) => ({
    id: row.id,
    title: row.title ?? "",
    volume: Number(row.volume),
    wikiPageId: row.wikiPageId != null ? Number(row.wikiPageId) : null,
    wikiTitle: row.wikiTitle,
    wikiRevId: row.wikiRevId != null ? Number(row.wikiRevId) : null,
  }));
}

export async function loadUnlinkedUsIssues(
  limit: number,
  afterId?: bigint,
): Promise<TrackedUsIssueRow[]> {
  const rows = await prisma.issue.findMany({
    where: {
      wikiPageId: null,
      series: {
        publisher: { original: true },
      },
      ...(afterId != null ? { id: { gt: afterId } } : {}),
    },
    orderBy: [{ id: "asc" }],
    take: limit,
    select: {
      id: true,
      number: true,
      wikiPageId: true,
      wikiTitle: true,
      wikiRevId: true,
      series: {
        select: {
          id: true,
          title: true,
          volume: true,
        },
      },
    },
  });

  return rows
    .filter((row) => row.series != null)
    .map((row) => ({
      id: row.id,
      number: row.number,
      seriesId: row.series!.id,
      seriesTitle: row.series!.title ?? "",
      seriesVolume: Number(row.series!.volume),
      wikiPageId: row.wikiPageId != null ? Number(row.wikiPageId) : null,
      wikiTitle: row.wikiTitle,
      wikiRevId: row.wikiRevId != null ? Number(row.wikiRevId) : null,
    }));
}

export async function loadTrackedUsIssues(
  limit: number,
  afterId?: bigint,
): Promise<TrackedUsIssueRow[]> {
  const rows = await prisma.issue.findMany({
    where: {
      wikiPageId: { not: null },
      series: {
        publisher: { original: true },
      },
      ...(afterId != null ? { id: { gt: afterId } } : {}),
    },
    orderBy: [{ id: "asc" }],
    take: limit,
    select: {
      id: true,
      number: true,
      wikiPageId: true,
      wikiTitle: true,
      wikiRevId: true,
      series: {
        select: {
          id: true,
          title: true,
          volume: true,
        },
      },
    },
  });

  return rows
    .filter((row) => row.series != null)
    .map((row) => ({
      id: row.id,
      number: row.number,
      seriesId: row.series!.id,
      seriesTitle: row.series!.title ?? "",
      seriesVolume: Number(row.series!.volume),
      wikiPageId: row.wikiPageId != null ? Number(row.wikiPageId) : null,
      wikiTitle: row.wikiTitle,
      wikiRevId: row.wikiRevId != null ? Number(row.wikiRevId) : null,
    }));
}

export async function touchSeriesWikiCheckedAt(seriesIds: bigint[], checkedAt: Date) {
  if (seriesIds.length === 0) return;
  await prisma.series.updateMany({
    where: { id: { in: seriesIds } },
    data: { wikiCheckedAt: checkedAt },
  });
}

export async function touchIssuesWikiCheckedAt(issueIds: bigint[], checkedAt: Date) {
  if (issueIds.length === 0) return;
  await prisma.issue.updateMany({
    where: { id: { in: issueIds } },
    data: { wikiCheckedAt: checkedAt },
  });
}

export async function updateSeriesWikiSyncState(
  seriesId: bigint,
  data: {
    wikiPageId?: number;
    wikiTitle?: string | null;
    wikiRevId?: number | null;
    wikiCheckedAt: Date;
  },
) {
  await prisma.series.update({
    where: { id: seriesId },
    data: {
      ...(typeof data.wikiPageId === "number" ? { wikiPageId: BigInt(data.wikiPageId) } : {}),
      ...(data.wikiTitle !== undefined ? { wikiTitle: data.wikiTitle } : {}),
      ...(data.wikiRevId !== undefined
        ? { wikiRevId: data.wikiRevId != null ? BigInt(data.wikiRevId) : null }
        : {}),
      wikiCheckedAt: data.wikiCheckedAt,
    },
  });
}

export async function updateIssueWikiSyncState(
  issueId: bigint,
  data: {
    wikiPageId?: number;
    wikiTitle?: string | null;
    wikiRevId?: number | null;
    wikiCheckedAt: Date;
  },
) {
  await prisma.issue.update({
    where: { id: issueId },
    data: {
      ...(typeof data.wikiPageId === "number" ? { wikiPageId: BigInt(data.wikiPageId) } : {}),
      ...(data.wikiTitle !== undefined ? { wikiTitle: data.wikiTitle } : {}),
      ...(data.wikiRevId !== undefined
        ? { wikiRevId: data.wikiRevId != null ? BigInt(data.wikiRevId) : null }
        : {}),
      wikiCheckedAt: data.wikiCheckedAt,
    },
  });
}

export async function createWikiChangeRequestIfNew(params: {
  fkIssue: bigint;
  type: "SERIES" | "ISSUE";
  kind: string;
  payload: Record<string, unknown>;
}): Promise<boolean> {
  const existing = await prisma.$queryRaw<
    Array<{ changerequest: unknown }>
  >(Prisma.sql`
    SELECT changerequest
    FROM shortbox.changerequests
    WHERE fk_issue = ${params.fkIssue}
      AND type = ${params.type}
    ORDER BY id DESC
    LIMIT 1
  `);

  const latest = existing[0]?.changerequest;
  if (latest && typeof latest === "object") {
    const prev = latest as Record<string, unknown>;
    if (
      prev.source === "us-wiki-watchdog" &&
      prev.kind === params.kind &&
      prev.fandomWikiRevId === params.payload.fandomWikiRevId &&
      prev.fandomWikiTitle === params.payload.fandomWikiTitle
    ) {
      return false;
    }
  }

  const jsonPayload = JSON.stringify({
    source: "us-wiki-watchdog",
    kind: params.kind,
    ...params.payload,
  });

  await prisma.$executeRaw(Prisma.sql`
    INSERT INTO shortbox.changerequests (fk_issue, createdat, type, changerequest)
    VALUES (${params.fkIssue}, ${new Date()}, ${params.type}, ${jsonPayload}::jsonb)
  `);

  return true;
}

export async function findFirstIssueIdForSeries(seriesId: bigint): Promise<bigint | null> {
  const first = await prisma.issue.findFirst({
    where: { fkSeries: seriesId },
    orderBy: [{ id: "asc" }],
    select: { id: true },
  });
  return first?.id ?? null;
}

export async function findDuplicateWikiSeries(): Promise<DuplicateWikiGroup[]> {
  const grouped = await prisma.series.groupBy({
    by: ["wikiPageId"],
    where: {
      wikiPageId: { not: null },
      publisher: { original: true },
    },
    _count: { id: true },
    having: {
      id: { _count: { gt: 1 } },
    },
  });

  if (grouped.length === 0) return [];

  const pageIds = grouped
    .map((g) => g.wikiPageId)
    .filter((id): id is bigint => id != null);

  const rows = await prisma.series.findMany({
    where: {
      wikiPageId: { in: pageIds },
      publisher: { original: true },
    },
    orderBy: [{ id: "asc" }],
    select: {
      id: true,
      title: true,
      volume: true,
      wikiPageId: true,
      wikiTitle: true,
    },
  });

  const byPageId = new Map<number, DuplicateWikiGroup>();
  for (const row of rows) {
    if (row.wikiPageId == null) continue;
    const pid = Number(row.wikiPageId);
    const group = byPageId.get(pid) ?? {
      wikiPageId: pid,
      wikiTitle: row.wikiTitle,
      items: [],
    };
    group.items.push({
      id: String(row.id),
      label: `${row.title ?? ""} (Vol. ${String(row.volume)})`,
    });
    byPageId.set(pid, group);
  }

  return Array.from(byPageId.values());
}

export async function findDuplicateWikiIssues(): Promise<DuplicateWikiGroup[]> {
  const grouped = await prisma.issue.groupBy({
    by: ["wikiPageId"],
    where: {
      wikiPageId: { not: null },
      series: {
        publisher: { original: true },
      },
    },
    _count: { id: true },
    having: {
      id: { _count: { gt: 1 } },
    },
  });

  if (grouped.length === 0) return [];

  const pageIds = grouped
    .map((g) => g.wikiPageId)
    .filter((id): id is bigint => id != null);

  const rows = await prisma.issue.findMany({
    where: {
      wikiPageId: { in: pageIds },
      series: {
        publisher: { original: true },
      },
    },
    orderBy: [{ id: "asc" }],
    select: {
      id: true,
      number: true,
      wikiPageId: true,
      wikiTitle: true,
      series: {
        select: {
          title: true,
          volume: true,
        },
      },
    },
  });

  const byPageId = new Map<number, DuplicateWikiGroup>();
  for (const row of rows) {
    if (row.wikiPageId == null) continue;
    const pid = Number(row.wikiPageId);
    const group = byPageId.get(pid) ?? {
      wikiPageId: pid,
      wikiTitle: row.wikiTitle,
      items: [],
    };
    group.items.push({
      id: String(row.id),
      label: `${row.series?.title ?? ""} Vol. ${String(row.series?.volume ?? 0)} #${row.number}`,
    });
    byPageId.set(pid, group);
  }

  return Array.from(byPageId.values());
}
