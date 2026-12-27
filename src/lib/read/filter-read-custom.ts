import "server-only";

import { Prisma } from "@prisma/client";
import {
  isIssueNeededInCollection,
  isIssueNotNeededInCollection,
} from "../collection-need-rules";
import {
  buildDirectIssueFilterWhere,
  type RuntimeFilter,
} from "./filter-read-direct";

export async function resolveCustomFilterToIssueIds(filter: RuntimeFilter): Promise<number[]> {
  const { prisma } = await import("../prisma/client");

  // 1. Resolve cross-scope issue IDs if cross filters are defined
  const hasCrossFilter = Boolean(
    filter.crossPublishers?.length ||
    filter.crossSeries?.length ||
    filter.crossNumber ||
    filter.crossVolume ||
    filter.crossStartYear ||
    filter.crossEndYear
  );

  const isUsMode = Boolean(filter.us);
  let otherStories: Array<{ id: bigint; fkParent: bigint | null }> = [];

  if (hasCrossFilter) {
    const publisherNames = (filter.crossPublishers && filter.crossPublishers.length > 0)
      ? filter.crossPublishers.map(p => p?.name).filter((n): n is string => Boolean(n))
      : [];

    const seriesOR = (filter.crossSeries && filter.crossSeries.length > 0)
      ? filter.crossSeries.map(s => {
          const hasVolume =
            s?.volume !== undefined &&
            s?.volume !== null &&
            String(s.volume).trim() !== "" &&
            Number.isFinite(Number(s.volume));
          const cond: Prisma.SeriesWhereInput = {
            title: s?.title || undefined,
            volume: hasVolume ? BigInt(Number(s!.volume)) : undefined,
            startYear: s?.startyear ? BigInt(s.startyear) : undefined,
            endYear: (s?.endyear !== undefined && s?.endyear !== null) ? BigInt(s.endyear) : undefined,
          };
          return cond;
        })
      : undefined;

    const startYearCond: Prisma.BigIntFilter | undefined = (filter.crossStartYear || filter.crossEndYear)
      ? {
          gte: filter.crossStartYear ? BigInt(filter.crossStartYear) : undefined,
          lte: filter.crossEndYear ? BigInt(filter.crossEndYear) : undefined,
        }
      : undefined;

    const seriesWhere: Prisma.SeriesWhereInput = {
      publisher: publisherNames.length > 0 ? {
        original: !isUsMode,
        name: { in: publisherNames }
      } : {
        original: !isUsMode
      },
      OR: seriesOR,
      volume: filter.crossVolume ? BigInt(filter.crossVolume) : undefined,
      startYear: startYearCond,
    };

    const otherScopeWhere: Prisma.IssueWhereInput = {
      series: seriesWhere,
      OR: filter.crossNumber ? [
        { number: filter.crossNumber },
        { legacyNumber: filter.crossNumber }
      ] : undefined
    };

    otherStories = await prisma.story.findMany({
      where: {
        issue: otherScopeWhere
      },
      select: { id: true, fkParent: true }
    });
  }

  // 2. Fetch candidates matching the direct filters.
  // Clone filter and delete cross-scope keys to prevent circular check.
  const directFilter = { ...filter };
  delete directFilter.crossPublishers;
  delete directFilter.crossSeries;
  delete directFilter.crossNumber;
  delete directFilter.crossVolume;
  delete directFilter.crossStartYear;
  delete directFilter.crossEndYear;
  delete directFilter.crossExclusive;
  delete directFilter.onlyIssuesWithMultipleCollectedVariants;
  delete directFilter.onlyIncompleteSeries;
  delete directFilter.onlyFirstOfMonthRelease;
  delete directFilter.onlySellingList;
  delete directFilter.onlyNeededByRules;
  delete directFilter.onlyNotNeededByRules;

  const directWhere = buildDirectIssueFilterWhere(directFilter);
  if (!directWhere) return [];

  const issueAndConditions: Prisma.IssueWhereInput[] = [directWhere];

  if (filter.onlyIssuesWithMultipleCollectedVariants) {
    const grouped = await prisma.variant.groupBy({
      by: ["fkIssue"],
      where: { collected: true },
      _count: { fkIssue: true },
      having: {
        fkIssue: {
          _count: {
            gt: 1,
          },
        },
      },
    });
    const issueIds = grouped.map((g) => g.fkIssue).filter((id): id is bigint => id != null);
    issueAndConditions.push({ id: { in: issueIds } });
  }

  if (filter.onlyIncompleteSeries) {
    const incompleteSeriesRows = await prisma.$queryRaw<Array<{ fk_series: bigint }>>`
      SELECT fk_series
      FROM shortbox.issue
      WHERE fk_series IS NOT NULL
      GROUP BY fk_series
      HAVING SUM(CASE WHEN no_owned_variants = false THEN 1 ELSE 0 END) < COUNT(*)
         AND SUM(CASE WHEN no_owned_variants = false THEN 1 ELSE 0 END) >= 1
    `;
    const seriesIds = incompleteSeriesRows.map((r) => r.fk_series);
    issueAndConditions.push({ fkSeries: { in: seriesIds } });
  }

  if (filter.onlyFirstOfMonthRelease) {
    const firstOfMonthRows = await prisma.$queryRaw<Array<{ fk_issue: bigint }>>`
      SELECT DISTINCT fk_issue
      FROM shortbox.variant
      WHERE fk_issue IS NOT NULL
        AND EXTRACT(DAY FROM releasedate) = 1
    `;
    const firstOfMonthIssueIds = firstOfMonthRows.map((r) => r.fk_issue);
    issueAndConditions.push({ id: { in: firstOfMonthIssueIds } });
  }

  if (filter.onlyUnownedPublisherFirstPrints) {
    // Find issues where:
    // 1. The user does not own any variant (no_owned_variants = true)
    // 2. The issue has at least one story with a parent (i.e. a German translation)
    // 3. No other issue from the same publisher published the same parent story earlier
    const publisherFirstPrintRows = await prisma.$queryRaw<Array<{ id: bigint }>>`
      SELECT DISTINCT i.id
      FROM shortbox.issue i
      JOIN shortbox.story s ON s.fk_issue = i.id
      JOIN (
        SELECT fk_issue, MIN(releasedate) AS min_release
        FROM shortbox.variant
        GROUP BY fk_issue
      ) v ON v.fk_issue = i.id
      WHERE i.no_owned_variants = true
        AND s.fk_parent IS NOT NULL
        AND i.fk_publisher IS NOT NULL
        AND NOT EXISTS (
          SELECT 1
          FROM shortbox.story s2
          JOIN shortbox.issue i2 ON i2.id = s2.fk_issue
          JOIN (
            SELECT fk_issue, MIN(releasedate) AS min_release
            FROM shortbox.variant
            GROUP BY fk_issue
          ) v2 ON v2.fk_issue = i2.id
          WHERE s2.fk_parent = s.fk_parent
            AND i2.fk_publisher = i.fk_publisher
            AND i2.id != i.id
            AND v2.min_release < v.min_release
        )
    `;
    const publisherFirstPrintIssueIds = publisherFirstPrintRows.map((r) => r.id);
    issueAndConditions.push({ id: { in: publisherFirstPrintIssueIds } });
  }

  if (hasCrossFilter) {
    if (isUsMode) {
      const parentStoryIds = otherStories.map(s => s.fkParent).filter((id): id is bigint => id != null);
      issueAndConditions.push({
        stories: {
          some: {
            id: { in: parentStoryIds }
          }
        }
      });
      if (filter.crossExclusive) {
        issueAndConditions.push({
          stories: {
            none: {
              children: { some: {} },
              id: { notIn: parentStoryIds }
            }
          }
        });
      }
    } else {
      const usStoryIds = otherStories.map(s => s.id);
      issueAndConditions.push({
        stories: {
          some: {
            fkParent: { in: usStoryIds }
          }
        }
      });
      if (filter.crossExclusive) {
        issueAndConditions.push({
          stories: {
            none: {
              fkParent: {
                notIn: usStoryIds,
                not: null
              }
            }
          }
        });
      }
    }
  }

  if (filter.onlySellingList) {
    const SELLING_BLACKLIST_ISSUE_IDS: bigint[] = [];
    const sellingCandidates = await prisma.issue.findMany({
      where: {
        AND: [
          ...issueAndConditions,
          {
            noOwnedVariants: false,
            publisher: {
              original: false,
            },
            NOT: [
              {
                isReprintOnly: true,
                variants: {
                  some: {
                    format: { equals: "Hardcover", mode: "insensitive" },
                    collected: true,
                  },
                },
              },
              {
                series: {
                  title: {
                    contains: "Gratis",
                    mode: "insensitive",
                  },
                },
              },
              {
                series: {
                  title: {
                    contains: "Marvel Tag",
                    mode: "insensitive",
                  },
                },
              },
              {
                hasFirstPrint: true,
              },
              {
                series: {
                  title: {
                    contains: "Spider-Man Komplett",
                    mode: "insensitive",
                  },
                },
              },
            ],
            id: { notIn: SELLING_BLACKLIST_ISSUE_IDS },
          },
        ],
      },
      select: {
        id: true,
        fkSeries: true,
        doublePublisherCollected: true,
        number: true,
        title: true,
        arcs: {
          select: {
            arc: { select: { title: true } },
          },
        },
        series: {
          select: {
            title: true,
            volume: true,
            startYear: true,
            publisher: { select: { name: true, original: true } },
            issues: {
              where: { number: "1" },
              take: 1,
              select: {
                variants: {
                  orderBy: [{ releaseDate: "asc" }, { id: "asc" }],
                  take: 1,
                  select: { releaseDate: true },
                },
              },
            },
          },
        },
        variants: {
          select: { collected: true, releaseDate: true },
        },
        stories: {
          select: {
            collected: true,
            firstApp: true,
            parent: {
              select: {
                title: true,
                issue: {
                  select: {
                    number: true,
                    title: true,
                    arcs: { select: { arc: { select: { title: true } } } },
                    series: {
                      select: {
                        title: true,
                        volume: true,
                        startYear: true,
                        publisher: { select: { name: true, original: true } },
                        issues: {
                          where: { number: "1" },
                          take: 1,
                          select: {
                            variants: {
                              orderBy: [{ releaseDate: "asc" }, { id: "asc" }],
                              take: 1,
                              select: { releaseDate: true },
                            },
                          },
                        },
                      },
                    },
                    variants: {
                      select: { releaseDate: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const pickEarliestSellingDate = (
      variants?: Array<{ releaseDate?: Date | null }> | null
    ): Date | null => {
      let earliest: Date | null = null;
      for (const v of variants ?? []) {
        if (!v?.releaseDate) continue;
        if (!earliest || v.releaseDate.getTime() < earliest.getTime()) {
          earliest = v.releaseDate;
        }
      }
      return earliest;
    };

    const baseSellingIssues = sellingCandidates.filter((candidate) => {
      if (candidate.doublePublisherCollected) return true;
      return isIssueNotNeededInCollection({
        us: Boolean(candidate.series?.publisher?.original),
        hasSession: true,
        anyVariantCollected: candidate.variants.some((v) => v.collected === true),
        issue: {
          seriesTitle: candidate.series?.title,
          seriesVolume: candidate.series?.volume != null ? Number(candidate.series.volume) : null,
          seriesStartYear:
            candidate.series?.startYear != null ? Number(candidate.series.startYear) : null,
          seriesFirstIssueReleaseDate: pickEarliestSellingDate(
            candidate.series?.issues?.[0]?.variants
          ),
          publisherName: candidate.series?.publisher?.name,
          issueNumber: candidate.number,
          issueTitle: candidate.title,
          releaseDate: pickEarliestSellingDate(candidate.variants),
          arcTitles: candidate.arcs.map((a) => a.arc.title),
        },
        stories: candidate.stories.map((story) => ({
          collected: story.collected,
          firstApp: Boolean(story.firstApp),
          parentIssue: story.parent?.issue
            ? {
                seriesTitle: story.parent.issue.series?.title,
                seriesVolume:
                  story.parent.issue.series?.volume != null
                    ? Number(story.parent.issue.series.volume)
                    : null,
                seriesStartYear:
                  story.parent.issue.series?.startYear != null
                    ? Number(story.parent.issue.series.startYear)
                    : null,
                seriesFirstIssueReleaseDate: pickEarliestSellingDate(
                  story.parent.issue.series?.issues?.[0]?.variants
                ),
                publisherName: story.parent.issue.series?.publisher?.name,
                issueNumber: story.parent.issue.number,
                issueTitle: story.parent.issue.title,
                releaseDate: pickEarliestSellingDate(story.parent.issue.variants),
                arcTitles: story.parent.issue.arcs.map((a) => a.arc.title),
                storyTitles: story.parent.title ? [story.parent.title] : [],
              }
            : null,
        })),
      });
    });

    const seriesCandidateMap = new Map<bigint, bigint[]>();
    for (const issue of baseSellingIssues) {
      if (issue.fkSeries === null) continue;
      const list = seriesCandidateMap.get(issue.fkSeries) || [];
      list.push(issue.id);
      seriesCandidateMap.set(issue.fkSeries, list);
    }

    const seriesIds = Array.from(seriesCandidateMap.keys());
    const seriesStats = seriesIds.length > 0 ? await prisma.$queryRaw<Array<{ fk_series: bigint; total_count: bigint; owned_count: bigint }>>`
      SELECT fk_series, COUNT(*) as total_count, SUM(CASE WHEN no_owned_variants = false THEN 1 ELSE 0 END) as owned_count
      FROM shortbox.issue
      WHERE fk_series IN (${Prisma.join(seriesIds)})
      GROUP BY fk_series
    ` : [];

    const statsMap = new Map<bigint, { total: number; owned: number }>();
    for (const row of seriesStats) {
      statsMap.set(row.fk_series, {
        total: Number(row.total_count),
        owned: Number(row.owned_count)
      });
    }

    const finalSellingIssueIds: bigint[] = [];
    for (const issue of baseSellingIssues) {
      if (issue.fkSeries === null) {
        finalSellingIssueIds.push(issue.id);
        continue;
      }
      const stats = statsMap.get(issue.fkSeries);
      if (!stats) {
        finalSellingIssueIds.push(issue.id);
        continue;
      }
      const sellingCountForSeries = seriesCandidateMap.get(issue.fkSeries)?.length || 0;

      const userOwnsAll = (stats.owned === stats.total);
      const allAreOnSellingList = (sellingCountForSeries === stats.total);

      if (userOwnsAll && !allAreOnSellingList) {
        continue;
      }

      finalSellingIssueIds.push(issue.id);
    }

    issueAndConditions.push({ id: { in: finalSellingIssueIds } });
  }

  if (filter.onlyNeededByRules || filter.onlyNotNeededByRules) {
    if (filter.onlyNeededByRules && filter.onlyNotNeededByRules) {
      return [];
    }

    const isNotNeededMode = Boolean(filter.onlyNotNeededByRules);
    issueAndConditions.push({
      variants: isNotNeededMode ? { some: { collected: true } } : { none: { collected: true } },
    });
    if (!filter.us) {
      issueAndConditions.push({
        stories: { some: {} },
      });
      if (!isNotNeededMode) {
        issueAndConditions.push({
          hasFirstPrint: true,
        });
      }
    }

    const candidates = await prisma.issue.findMany({
      where: {
        AND: issueAndConditions,
      },
      select: {
        id: true,
        fkSeries: true,
        number: true,
        numberNumeric: true,
        title: true,
        arcs: {
          select: {
            arc: { select: { title: true } },
          },
        },
        series: {
          select: {
            title: true,
            volume: true,
            startYear: true,
            publisher: { select: { name: true, original: true } },
            issues: {
              where: { number: "1" },
              take: 1,
              select: {
                variants: {
                  orderBy: [{ releaseDate: "asc" }, { id: "asc" }],
                  take: 1,
                  select: { releaseDate: true },
                },
              },
            },
          },
        },
        variants: {
          select: { collected: true, releaseDate: true },
        },
        stories: {
          select: {
            collected: true,
            firstApp: true,
            parent: {
              select: {
                title: true,
                issue: {
                  select: {
                    number: true,
                    title: true,
                    arcs: { select: { arc: { select: { title: true } } } },
                    series: {
                      select: {
                        title: true,
                        volume: true,
                        startYear: true,
                        publisher: { select: { name: true, original: true } },
                        issues: {
                          where: { number: "1" },
                          take: 1,
                          select: {
                            variants: {
                              orderBy: [{ releaseDate: "asc" }, { id: "asc" }],
                              take: 1,
                              select: { releaseDate: true },
                            },
                          },
                        },
                      },
                    },
                    variants: {
                      select: { releaseDate: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const pickEarliestDate = (variants?: Array<{ releaseDate?: Date | null }> | null): Date | null => {
      let earliest: Date | null = null;
      for (const v of variants ?? []) {
        if (!v?.releaseDate) continue;
        if (!earliest || v.releaseDate.getTime() < earliest.getTime()) {
          earliest = v.releaseDate;
        }
      }
      return earliest;
    };

    const toCollectionNeedInput = (candidate: (typeof candidates)[number]) => {
      const us = Boolean(candidate.series?.publisher?.original);
      const anyVariantCollected = candidate.variants.some((v) => v.collected === true);
      return {
        us,
        hasSession: true,
        anyVariantCollected,
        issue: {
          seriesTitle: candidate.series?.title,
          seriesVolume: candidate.series?.volume != null ? Number(candidate.series.volume) : null,
          seriesStartYear: candidate.series?.startYear != null ? Number(candidate.series.startYear) : null,
          seriesFirstIssueReleaseDate: pickEarliestDate(candidate.series?.issues?.[0]?.variants),
          publisherName: candidate.series?.publisher?.name,
          issueNumber: candidate.number,
          issueTitle: candidate.title,
          releaseDate: pickEarliestDate(candidate.variants),
          arcTitles: candidate.arcs.map((a) => a.arc.title),
        },
        stories: candidate.stories.map((story) => ({
          collected: story.collected,
          firstApp: Boolean(story.firstApp),
          parentIssue: story.parent?.issue
            ? {
                seriesTitle: story.parent.issue.series?.title,
                seriesVolume:
                  story.parent.issue.series?.volume != null ? Number(story.parent.issue.series.volume) : null,
                seriesStartYear:
                  story.parent.issue.series?.startYear != null ? Number(story.parent.issue.series.startYear) : null,
                seriesFirstIssueReleaseDate: pickEarliestDate(
                  story.parent.issue.series?.issues?.[0]?.variants
                ),
                publisherName: story.parent.issue.series?.publisher?.name,
                issueNumber: story.parent.issue.number,
                issueTitle: story.parent.issue.title,
                releaseDate: pickEarliestDate(story.parent.issue.variants),
                arcTitles: story.parent.issue.arcs.map((a) => a.arc.title),
                storyTitles: story.parent.title ? [story.parent.title] : [],
              }
            : null,
        })),
      };
    };

    const neededCandidates = candidates.filter((candidate) =>
      isNotNeededMode
        ? isIssueNotNeededInCollection(toCollectionNeedInput(candidate))
        : isIssueNeededInCollection(toCollectionNeedInput(candidate))
    );

    if (isNotNeededMode) {
      return neededCandidates.map((c) => Number(c.id));
    }

    const parseIssueOrderNumber = (
      issueNumber: string | null | undefined,
      numberNumeric: unknown
    ): number | null => {
      if (numberNumeric != null) return Number(numberNumeric);
      const match = /^(\d+)/.exec((issueNumber ?? "").trim());
      return match ? Number(match[1]) : null;
    };

    // Serien-Abbruch-Regel: If an earlier uncollected issue in the same DE series is already
    // not needed, treat the series as dropped and exclude later backup-only triggers.
    const deSeriesIds = Array.from(
      new Set(
        neededCandidates
          .filter(
            (c) =>
              !c.series?.publisher?.original &&
              c.fkSeries != null &&
              parseIssueOrderNumber(c.number, c.numberNumeric) != null
          )
          .map((c) => c.fkSeries!)
      )
    );

    const earliestDroppedBySeries = new Map<bigint, number>();
    if (deSeriesIds.length > 0) {
      const seriesIssues = await prisma.issue.findMany({
        where: {
          fkSeries: { in: deSeriesIds },
          variants: { none: { collected: true } },
        },
        select: {
          id: true,
          fkSeries: true,
          number: true,
          numberNumeric: true,
          title: true,
          arcs: { select: { arc: { select: { title: true } } } },
          series: {
            select: {
              title: true,
              volume: true,
              startYear: true,
              publisher: { select: { name: true, original: true } },
              issues: {
                where: { number: "1" },
                take: 1,
                select: {
                  variants: {
                    orderBy: [{ releaseDate: "asc" }, { id: "asc" }],
                    take: 1,
                    select: { releaseDate: true },
                  },
                },
              },
            },
          },
          variants: { select: { collected: true, releaseDate: true } },
          stories: {
            select: {
              collected: true,
              firstApp: true,
              parent: {
                select: {
                  title: true,
                  issue: {
                    select: {
                      number: true,
                      title: true,
                      arcs: { select: { arc: { select: { title: true } } } },
                      series: {
                        select: {
                          title: true,
                          volume: true,
                          startYear: true,
                          publisher: { select: { name: true, original: true } },
                          issues: {
                            where: { number: "1" },
                            take: 1,
                            select: {
                              variants: {
                                orderBy: [{ releaseDate: "asc" }, { id: "asc" }],
                                take: 1,
                                select: { releaseDate: true },
                              },
                            },
                          },
                        },
                      },
                      variants: { select: { releaseDate: true } },
                    },
                  },
                },
              },
            },
          },
        },
      });

      for (const si of seriesIssues) {
        if (si.fkSeries == null) continue;
        const num = parseIssueOrderNumber(si.number, si.numberNumeric);
        if (num == null) continue;
        if (isIssueNeededInCollection(toCollectionNeedInput(si))) continue;
        const prev = earliestDroppedBySeries.get(si.fkSeries);
        if (prev === undefined || num < prev) {
          earliestDroppedBySeries.set(si.fkSeries, num);
        }
      }
    }

    return neededCandidates
      .filter((c) => {
        if (c.series?.publisher?.original || c.fkSeries == null) {
          return true;
        }
        const num = parseIssueOrderNumber(c.number, c.numberNumeric);
        if (num == null) return true;
        const droppedAt = earliestDroppedBySeries.get(c.fkSeries);
        return droppedAt === undefined || num <= droppedAt;
      })
      .map((c) => Number(c.id));
  }

  const candidates = await prisma.issue.findMany({
    where: {
      AND: issueAndConditions
    },
    select: {
      id: true
    }
  });

  return candidates.map(c => Number(c.id));
}

export function isCustomIdListFilterLeaf(filter: RuntimeFilter): boolean {
  return Boolean(
    filter.crossPublishers?.length ||
    filter.crossSeries?.length ||
    filter.crossNumber ||
    filter.crossVolume ||
    filter.crossStartYear ||
    filter.crossEndYear ||
    filter.onlyIssuesWithMultipleCollectedVariants ||
    filter.onlyIncompleteSeries ||
    filter.onlyFirstOfMonthRelease ||
    filter.onlySellingList ||
    filter.onlyUnownedPublisherFirstPrints ||
    filter.onlyNeededByRules ||
    filter.onlyNotNeededByRules
  );
}

export function hasCustomIdListFilterInTree(filter: unknown): boolean {
  if (!filter || typeof filter !== "object") return false;
  const filterObj = filter as Record<string, unknown>;
  if ("operator" in filterObj && Array.isArray(filterObj.operands)) {
    return filterObj.operands.some(hasCustomIdListFilterInTree);
  }
  return isCustomIdListFilterLeaf(filter as RuntimeFilter);
}
