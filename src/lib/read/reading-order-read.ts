import "server-only";

import type { SelectedRoot } from "../../types/domain";
import { prisma } from "../prisma/client";
import { generateLabel } from "../routes/hierarchy";
import { buildDetailPageUrl } from "../url-builder";
import type {
  RawReadingOrderInput,
  ReadingOrderTargetIssue,
  SeriesNavigationContext,
  SeriesNeighborLink,
} from "../../types/reading-order";

function formatSeriesIssueLabel(params: {
  seriesTitle?: string | null;
  volume?: bigint | number | null;
  startYear?: bigint | number | null;
  issueNumber?: string | null;
}): string {
  const seriesLabel = generateLabel({
    series: {
      title: params.seriesTitle ?? "",
      volume: params.volume ? Number(params.volume) : 1,
      startyear: params.startYear ? Number(params.startYear) : 0,
      publisher: { name: "Marvel" },
    } as SelectedRoot["series"],
  }).trim();
  const title = seriesLabel || (params.seriesTitle ?? "").trim();
  const number = (params.issueNumber ?? "").trim();
  const numberPart = number ? ` #${number}` : "";
  return `${title}${numberPart}`.trim() || "Unbekannte Ausgabe";
}

function toSeriesNeighborLink(
  iss: {
    id: bigint;
    number: string;
    series: {
      title: string | null;
      startYear: bigint;
      volume: bigint;
      publisher: { name: string } | null;
    } | null;
    publisher: { name: string } | null;
    variants: Array<{ format: string; variantLabel: string | null }>;
  },
  us: boolean,
): SeriesNeighborLink {
  const series = iss.series;
  const publisher = series?.publisher ?? iss.publisher;
  const firstVariant = iss.variants[0];

  return {
    id: String(iss.id),
    label: formatSeriesIssueLabel({
      seriesTitle: series?.title,
      volume: series?.volume,
      startYear: series?.startYear,
      issueNumber: iss.number,
    }),
    url: buildDetailPageUrl({
      locale: us ? "us" : "de",
      publisherName: publisher?.name ?? (us ? "Marvel" : ""),
      seriesTitle: series?.title ?? "",
      seriesYear: series?.startYear ? Number(series.startYear) : 0,
      seriesVolume: series?.volume ? Number(series.volume) : 1,
      issueNumber: iss.number,
      format: firstVariant?.format ?? undefined,
      variant: firstVariant?.variantLabel ?? undefined,
    }),
  };
}

export async function readSeriesNavigationForIssue(params: {
  issueId: string | number;
  us: boolean;
}): Promise<SeriesNavigationContext | null> {
  const issueIdStr = String(params.issueId ?? "").trim();
  if (!issueIdStr || !/^\d+$/.test(issueIdStr)) return null;

  const currentIssue = await prisma.issue.findUnique({
    where: { id: BigInt(issueIdStr) },
    select: {
      id: true,
      fkSeries: true,
      series: {
        select: {
          id: true,
          title: true,
          volume: true,
          startYear: true,
          fkPublisher: true,
        },
      },
    },
  });
  if (!currentIssue?.fkSeries || !currentIssue.series) return null;

  const siblings = await prisma.issue.findMany({
    where: { fkSeries: currentIssue.fkSeries },
    select: {
      id: true,
      number: true,
      numberNumeric: true,
      publisher: { select: { name: true } },
      series: {
        select: {
          title: true,
          startYear: true,
          volume: true,
          publisher: { select: { name: true } },
        },
      },
      variants: {
        select: { format: true, variantLabel: true },
        take: 1,
      },
    },
    orderBy: [{ numberNumeric: "asc" }, { number: "asc" }, { id: "asc" }],
  });

  const idx = siblings.findIndex((s) => s.id === currentIssue.id);
  if (idx === -1) return null;

  let previous = idx > 0 ? toSeriesNeighborLink(siblings[idx - 1], params.us) : null;
  let next = idx < siblings.length - 1 ? toSeriesNeighborLink(siblings[idx + 1], params.us) : null;

  const seriesTitle = currentIssue.series.title;
  const fkPublisher = currentIssue.series.fkPublisher;

  if (!previous && seriesTitle && fkPublisher) {
    const prevSeriesList = await prisma.series.findMany({
      where: {
        title: seriesTitle,
        fkPublisher,
        volume: { lt: currentIssue.series.volume },
      },
      orderBy: [{ volume: "desc" }, { startYear: "desc" }],
      take: 1,
      select: { id: true },
    });

    if (prevSeriesList[0]) {
      const prevSeriesIssues = await prisma.issue.findMany({
        where: { fkSeries: prevSeriesList[0].id },
        select: {
          id: true,
          number: true,
          numberNumeric: true,
          publisher: { select: { name: true } },
          series: {
            select: {
              title: true,
              startYear: true,
              volume: true,
              publisher: { select: { name: true } },
            },
          },
          variants: {
            select: { format: true, variantLabel: true },
            take: 1,
          },
        },
        orderBy: [{ numberNumeric: "desc" }, { number: "desc" }, { id: "desc" }],
        take: 1,
      });
      if (prevSeriesIssues[0]) {
        previous = toSeriesNeighborLink(prevSeriesIssues[0], params.us);
      }
    }
  }

  if (!next && seriesTitle && fkPublisher) {
    const nextSeriesList = await prisma.series.findMany({
      where: {
        title: seriesTitle,
        fkPublisher,
        volume: { gt: currentIssue.series.volume },
      },
      orderBy: [{ volume: "asc" }, { startYear: "asc" }],
      take: 1,
      select: { id: true },
    });

    if (nextSeriesList[0]) {
      const nextSeriesIssues = await prisma.issue.findMany({
        where: { fkSeries: nextSeriesList[0].id },
        select: {
          id: true,
          number: true,
          numberNumeric: true,
          publisher: { select: { name: true } },
          series: {
            select: {
              title: true,
              startYear: true,
              volume: true,
              publisher: { select: { name: true } },
            },
          },
          variants: {
            select: { format: true, variantLabel: true },
            take: 1,
          },
        },
        orderBy: [{ numberNumeric: "asc" }, { number: "asc" }, { id: "asc" }],
        take: 1,
      });
      if (nextSeriesIssues[0]) {
        next = toSeriesNeighborLink(nextSeriesIssues[0], params.us);
      }
    }
  }

  if (!previous && !next) return null;
  return { previous, next };
}

export async function readRawReadingOrdersForIssue(params: {
  issueId: string | number;
  us: boolean;
}): Promise<{
  issueIdStr: string;
  containedUsIssueIds: Set<string>;
  currentPartByUsIssueId: Map<string, number>;
  readingOrders: RawReadingOrderInput[];
}> {
  const issueIdStr = String(params.issueId ?? "").trim();
  const containedUsIssueIds = new Set<string>();
  const currentPartByUsIssueId = new Map<string, number>();

  if (!issueIdStr || !/^\d+$/.test(issueIdStr)) {
    return { issueIdStr, containedUsIssueIds, currentPartByUsIssueId, readingOrders: [] };
  }

  const issueBigInt = BigInt(issueIdStr);

  if (params.us) {
    containedUsIssueIds.add(issueIdStr);
  } else {
    const deStories = await prisma.story.findMany({
      where: { fkIssue: issueBigInt, fkParent: { not: null } },
      select: {
        partNumber: true,
        parent: {
          select: {
            fkIssue: true,
          },
        },
      },
    });

    for (const story of deStories) {
      if (story.parent?.fkIssue) {
        const usId = String(story.parent.fkIssue);
        containedUsIssueIds.add(usId);
        if (typeof story.partNumber === "number" && story.partNumber > 0) {
          currentPartByUsIssueId.set(usId, story.partNumber);
        }
      }
    }
  }

  if (containedUsIssueIds.size === 0) {
    return { issueIdStr, containedUsIssueIds, currentPartByUsIssueId, readingOrders: [] };
  }

  const usIssueBigInts = Array.from(containedUsIssueIds).map((id) => BigInt(id));

  if (typeof prisma.readingOrder?.findMany !== "function") {
    return { issueIdStr, containedUsIssueIds, currentPartByUsIssueId, readingOrders: [] };
  }

  const orders = await prisma.readingOrder.findMany({
    where: {
      entries: {
        some: {
          fkIssue: { in: usIssueBigInts },
        },
      },
    },
    include: {
      arc: { select: { type: true } },
      entries: {
        orderBy: { position: "asc" },
        include: {
          issue: {
            include: {
              publisher: true,
              series: {
                include: { publisher: true },
              },
              variants: {
                select: {
                  format: true,
                  variantLabel: true,
                  collected: true,
                },
              },
              stories: {
                select: {
                  children: {
                    select: {
                      partNumber: true,
                      issue: {
                        include: {
                          publisher: true,
                          series: {
                            include: { publisher: true },
                          },
                          variants: {
                            select: {
                              format: true,
                              variantLabel: true,
                              collected: true,
                              releaseDate: true,
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (orders.length === 0) {
    return { issueIdStr, containedUsIssueIds, currentPartByUsIssueId, readingOrders: [] };
  }

  const rawInputs: RawReadingOrderInput[] = orders.map((order) => ({
    readingOrderId: String(order.id),
    title: order.title,
    slug: order.slug,
    arcType: order.arc?.type ?? null,
    entries: order.entries.map((entry) => {
      const usIssue = entry.issue;
      const usSeries = usIssue.series;
      const usPublisher = usSeries?.publisher ?? usIssue.publisher;
      const usFirstVariant = usIssue.variants[0];

      const usLabel = formatSeriesIssueLabel({
        seriesTitle: usSeries?.title,
        volume: usSeries?.volume,
        startYear: usSeries?.startYear,
        issueNumber: usIssue.number,
      });

      const usUrl = buildDetailPageUrl({
        locale: "us",
        publisherName: usPublisher?.name ?? "Marvel",
        seriesTitle: usSeries?.title ?? "",
        seriesYear: usSeries?.startYear ? Number(usSeries.startYear) : 0,
        seriesVolume: usSeries?.volume ? Number(usSeries.volume) : 1,
        issueNumber: usIssue.number,
        format: usFirstVariant?.format ?? undefined,
        variant: usFirstVariant?.variantLabel ?? undefined,
      });

      const deTargetMap = new Map<string, ReadingOrderTargetIssue>();
      const releaseDateMsById = new Map<string, number | null>();
      if (!params.us && "stories" in usIssue && Array.isArray(usIssue.stories)) {
        for (const story of usIssue.stories) {
          for (const child of story.children ?? []) {
            const deIssue = child.issue;
            if (!deIssue) continue;
            const deId = String(deIssue.id);
            if (deTargetMap.has(deId)) continue;

            const deSeries = deIssue.series;
            const dePublisher = deSeries?.publisher ?? deIssue.publisher;
            const deFirstVariant = deIssue.variants[0];
            const isCollected = deIssue.variants.some((v) => v.collected === true);
            const releaseDates = deIssue.variants
              .map((v) => (v.releaseDate ? v.releaseDate.getTime() : null))
              .filter((ms): ms is number => ms !== null);
            const releaseDateMs = releaseDates.length > 0 ? Math.min(...releaseDates) : null;

            releaseDateMsById.set(deId, releaseDateMs);
            deTargetMap.set(deId, {
              id: deId,
              label: formatSeriesIssueLabel({
                seriesTitle: deSeries?.title,
                volume: deSeries?.volume,
                startYear: deSeries?.startYear,
                issueNumber: deIssue.number,
              }),
              url: buildDetailPageUrl({
                locale: "de",
                publisherName: dePublisher?.name ?? "",
                seriesTitle: deSeries?.title ?? "",
                seriesYear: deSeries?.startYear ? Number(deSeries.startYear) : 0,
                seriesVolume: deSeries?.volume ? Number(deSeries.volume) : 1,
                issueNumber: deIssue.number,
                format: deFirstVariant?.format ?? undefined,
                variant: deFirstVariant?.variantLabel ?? undefined,
              }),
              format: deFirstVariant?.format ?? null,
              collected: isCollected,
              partNumber: child.partNumber ?? null,
            });
          }
        }
      }

      const sortedDeTargets = Array.from(deTargetMap.values()).sort((a, b) => {
        const aDate = releaseDateMsById.get(a.id) ?? null;
        const bDate = releaseDateMsById.get(b.id) ?? null;
        if (aDate !== null && bDate !== null && aDate !== bDate) {
          return aDate - bDate;
        }
        if (aDate !== null && bDate === null) return -1;
        if (aDate === null && bDate !== null) return 1;
        return Number(a.id) - Number(b.id);
      });

      return {
        fkIssue: String(entry.fkIssue),
        position: entry.position,
        note: entry.note,
        usLabel,
        usUrl,
        deTargets: sortedDeTargets,
      };
    }),
  }));

  return {
    issueIdStr,
    containedUsIssueIds,
    currentPartByUsIssueId,
    readingOrders: rawInputs,
  };
}
