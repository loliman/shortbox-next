import "server-only";

import { prisma } from "../prisma/client";

export interface ArcWithIssuesSyncRow {
  id: string;
  title: string;
  issues: Array<{
    id: string;
    releaseDateMs: number | null;
    startYear: number;
    numberNumeric: number;
  }>;
}

export async function loadAllArcsWithUsIssues(): Promise<ArcWithIssuesSyncRow[]> {
  const arcs = await prisma.arc.findMany({
    select: {
      id: true,
      title: true,
      issues: {
        where: {
          issue: {
            series: { publisher: { original: true } },
          },
        },
        select: {
          issue: {
            select: {
              id: true,
              numberNumeric: true,
              series: { select: { startYear: true } },
              variants: {
                select: { releaseDate: true },
                where: { releaseDate: { not: null } },
                orderBy: { releaseDate: "asc" },
                take: 1,
              },
            },
          },
        },
      },
    },
  });

  return arcs.map((arc) => ({
    id: String(arc.id),
    title: arc.title,
    issues: arc.issues.map((link) => {
      const rel = link.issue.variants[0]?.releaseDate ?? null;
      return {
        id: String(link.issue.id),
        releaseDateMs: rel ? rel.getTime() : null,
        startYear: Number(link.issue.series?.startYear ?? 0),
        numberNumeric: Number(link.issue.numberNumeric ?? 0),
      };
    }),
  }));
}

export async function upsertSyncedReadingOrder(params: {
  title: string;
  slug: string;
  source: string;
  sourceUrl: string;
  fkArc: string | null;
  issueIds: string[];
}): Promise<void> {
  const fkArc = params.fkArc ? BigInt(params.fkArc) : null;
  const matchedIds = params.issueIds.map((id) => BigInt(id));

  await prisma.$transaction(async (tx) => {
    const existing = await tx.readingOrder.findFirst({
      where: fkArc
        ? { OR: [{ fkArc }, { slug: params.slug }] }
        : { slug: params.slug },
      select: { id: true },
    });

    if (existing) {
      await tx.readingOrderEntry.deleteMany({
        where: { fkReadingOrder: existing.id },
      });
      await tx.readingOrder.update({
        where: { id: existing.id },
        data: {
          title: params.title,
          slug: params.slug,
          source: params.source,
          sourceUrl: params.sourceUrl,
          fkArc,
          entries: {
            create: matchedIds.map((fkIssue, idx) => ({
              fkIssue,
              position: idx + 1,
            })),
          },
        },
      });
    } else {
      await tx.readingOrder.create({
        data: {
          title: params.title,
          slug: params.slug,
          source: params.source,
          sourceUrl: params.sourceUrl,
          fkArc,
          entries: {
            create: matchedIds.map((fkIssue, idx) => ({
              fkIssue,
              position: idx + 1,
            })),
          },
        },
      });
    }
  });
}
