import "server-only";

import { prisma } from "../../prisma/client";
import { Prisma } from "@prisma/client";
import { buildPublisherWhere, formatDate, formatPrice, preferredVariantSelect } from "./helpers";
import type {
  McpDeepSearchResult,
  McpIssueDetails,
  McpIssueRow,
  McpPublisher,
  McpSearchResult,
  McpSeriesDetails,
  McpSeriesRow,
  McpStorylineChronologyResult,
  McpStoryPublicationMatch,
  McpStoryPublicationResult,
} from "./types";

// ── list_publishers ──────────────────────────────────────────────────────────

export async function mcpListPublishers(params: {
  name_pattern?: string;
  original?: boolean;
}): Promise<McpPublisher[]> {
  const publishers = await prisma.publisher.findMany({
    where: buildPublisherWhere(params.name_pattern, params.original),
    select: {
      id: true,
      name: true,
      original: true,
      startYear: true,
      endYear: true,
      series: {
        select: {
          issues: {
            select: {
              variants: {
                select: { collected: true },
              },
            },
          },
        },
      },
    },
    orderBy: { name: "asc" },
  });

  return publishers.map((p) => {
    const allIssues = p.series.flatMap((s) => s.issues);
    const totalIssues = allIssues.length;
    const collectedIssues = allIssues.filter((i) => i.variants.some((v) => v.collected === true)).length;
    return {
      id: Number(p.id),
      name: p.name,
      original: p.original,
      startYear: Number(p.startYear),
      endYear: p.endYear != null ? Number(p.endYear) : null,
      totalIssues,
      collectedIssues,
    };
  });
}

// ── list_series ──────────────────────────────────────────────────────────────

export async function mcpListSeries(params: {
  publisher_pattern?: string;
  title_pattern?: string;
  start_year_from?: number;
  start_year_to?: number;
  is_complete?: boolean;
  min_collected?: number;
  sort_by?: "completion" | "missing" | "name" | "start_year";
  limit?: number;
}): Promise<McpSeriesRow[]> {
  const rows = await prisma.series.findMany({
    where: {
      publisher: buildPublisherWhere(params.publisher_pattern, undefined),
      ...(params.title_pattern
        ? { title: { contains: params.title_pattern, mode: "insensitive" } }
        : {}),
      ...(params.start_year_from != null
        ? { startYear: { gte: BigInt(params.start_year_from) } }
        : {}),
      ...(params.start_year_to != null
        ? { startYear: { lte: BigInt(params.start_year_to) } }
        : {}),
    },
    select: {
      id: true,
      title: true,
      volume: true,
      startYear: true,
      endYear: true,
      publisher: { select: { name: true } },
      issues: {
        select: {
          variants: {
            select: { collected: true },
          },
        },
      },
    },
  });

  let results: McpSeriesRow[] = rows
    .map((s) => {
      const total = s.issues.length;
      const collected = s.issues.filter((i) => i.variants.some((v) => v.collected === true)).length;
      const missing = total - collected;
      const completionPercent = total > 0 ? Math.round((collected / total) * 100) : 0;
      const isComplete = total > 0 && missing === 0;
      return {
        id: Number(s.id),
        title: s.title ?? "",
        volume: Number(s.volume),
        publisher: s.publisher?.name ?? "",
        startYear: Number(s.startYear),
        endYear: s.endYear != null ? Number(s.endYear) : null,
        total,
        collected,
        missing,
        completionPercent,
        isComplete,
      };
    })
    .filter((r) => r.collected >= (params.min_collected ?? 0));

  if (params.is_complete != null) {
    results = results.filter((r) => r.isComplete === params.is_complete);
  }

  const sortBy = params.sort_by ?? "name";
  results.sort((a, b) => {
    if (sortBy === "missing") return b.missing - a.missing;
    if (sortBy === "completion") return b.completionPercent - a.completionPercent;
    if (sortBy === "start_year") return a.startYear - b.startYear;
    return a.title.localeCompare(b.title);
  });

  return results.slice(0, params.limit ?? 50);
}

// ── list_issues ──────────────────────────────────────────────────────────────

export async function mcpListIssues(params: {
  publisher_pattern?: string;
  series_title?: string;
  series_start_year_from?: number;
  series_start_year_to?: number;
  number?: string;
  collected?: boolean;
  formats?: string[];
  exclude_formats?: string[];
  is_reprint_only?: boolean;
  has_first_print?: boolean;
  has_only_print?: boolean;
  series_is_complete?: boolean;
  original?: boolean;
  us_series_start_year_from?: number;
  us_series_start_year_to?: number;
  us_release_after?: string;
  cursor?: string;
  limit?: number;
}): Promise<{ data: McpIssueRow[]; nextCursor: string | null }> {
  let seriesIdFilter: bigint[] | undefined;
  if (params.series_is_complete != null) {
    const allSeries = await prisma.series.findMany({
      where: { publisher: buildPublisherWhere(params.publisher_pattern, params.original) },
      select: {
        id: true,
        issues: {
          select: {
            variants: {
              select: { collected: true },
            },
          },
        },
      },
    });
    const completeSeries = allSeries.filter(
      (s) => s.issues.length > 0 && s.issues.every((i) => i.variants.some((v) => v.collected === true)),
    );
    if (params.series_is_complete === true) {
      seriesIdFilter = completeSeries.map((s) => s.id);
    } else {
      const completeIds = new Set(completeSeries.map((s) => String(s.id)));
      seriesIdFilter = allSeries
        .filter((s) => !completeIds.has(String(s.id)))
        .map((s) => s.id);
    }
    if (seriesIdFilter.length === 0) return { data: [], nextCursor: null };
  }

  const hasUsYearFilter =
    params.us_series_start_year_from != null || params.us_series_start_year_to != null;

  const failingStoryConditions: object[] = [{ fkParent: null }];
  if (hasUsYearFilter) {
    const outsideRange: object[] = [];
    if (params.us_series_start_year_from != null) {
      outsideRange.push({ startYear: { lt: BigInt(params.us_series_start_year_from) } });
    }
    if (params.us_series_start_year_to != null) {
      outsideRange.push({ startYear: { gt: BigInt(params.us_series_start_year_to) } });
    }
    failingStoryConditions.push({
      parent: { issue: { series: { OR: outsideRange } } },
    });
  }

  const variantWhere: object[] = [];
  if (params.collected != null) {
    if (params.collected) {
      variantWhere.push({ variants: { some: { collected: true } } });
    } else {
      variantWhere.push({ variants: { none: { collected: true } } });
    }
  }
  if (params.formats?.length) {
    variantWhere.push({ variants: { some: { format: { in: params.formats } } } });
  }
  if (params.exclude_formats?.length) {
    variantWhere.push({ NOT: { variants: { every: { format: { in: params.exclude_formats } } } } });
  }

  const usReleaseDateFilter = params.us_release_after ? new Date(`${params.us_release_after}-01`) : undefined;

  const takeLimit = Math.min(params.limit ?? 50, 200);

  const issues = await prisma.issue.findMany({
    where: {
      AND: [
        {
          series: {
            publisher: buildPublisherWhere(params.publisher_pattern, params.original),
            ...(params.series_title
              ? { title: { contains: params.series_title, mode: "insensitive" } }
              : {}),
            ...(params.series_start_year_from != null
              ? { startYear: { gte: BigInt(params.series_start_year_from) } }
              : {}),
            ...(params.series_start_year_to != null
              ? { startYear: { lte: BigInt(params.series_start_year_to) } }
              : {}),
          },
        },
        ...(params.number ? [{ number: params.number }] : []),
        ...(params.is_reprint_only != null ? [{ isReprintOnly: params.is_reprint_only }] : []),
        ...(params.has_first_print != null ? [{ hasFirstPrint: params.has_first_print }] : []),
        ...(params.has_only_print != null ? [{ hasOnlyPrint: params.has_only_print }] : []),
        ...(seriesIdFilter ? [{ fkSeries: { in: seriesIdFilter } }] : []),
        ...variantWhere,
        ...(hasUsYearFilter
          ? [
              { stories: { some: {} } },
              { NOT: { stories: { some: { OR: failingStoryConditions } } } },
            ]
          : []),
        ...(usReleaseDateFilter
          ? [
              {
                stories: {
                  some: {
                    parent: {
                      issue: {
                        variants: {
                          some: {
                            OR: [
                              { releaseDate: { gte: usReleaseDateFilter } },
                              { releaseDate: null },
                            ],
                          },
                        },
                      },
                    },
                  },
                },
              },
            ]
          : []),
      ],
    },
    select: {
      id: true,
      number: true,
      title: true,
      fkSeries: true,
      isReprintOnly: true,
      hasFirstPrint: true,
      hasOnlyPrint: true,
      hasExclusiveStory: true,
      hasOtherOnlyTb: true,
      series: {
        select: {
          title: true,
          volume: true,
          publisher: { select: { name: true } },
        },
      },
      variants: preferredVariantSelect,
      stories: {
        select: {
          parent: {
            select: {
              issue: {
                select: {
                  title: true,
                  number: true,
                  series: { select: { title: true, volume: true } },
                  variants: {
                    select: { releaseDate: true },
                    orderBy: { releaseDate: "asc" },
                    take: 1,
                  },
                },
              },
            },
          },
        },
      },
    },
    orderBy: [
      { series: { publisher: { name: "asc" } } },
      { series: { title: "asc" } },
      { numberNumeric: "asc" },
      { number: "asc" },
      { id: "asc" },
    ],
    take: takeLimit + 1,
    skip: params.cursor ? 1 : 0,
    cursor: params.cursor ? { id: BigInt(params.cursor) } : undefined,
  });

  const hasNextPage = issues.length > takeLimit;
  const dataIssues = hasNextPage ? issues.slice(0, -1) : issues;
  const nextCursor = hasNextPage ? String(dataIssues[dataIssues.length - 1].id) : null;

  const data = dataIssues.map((i) => {
    const v = (params.collected ? i.variants.find((vx) => vx.collected === true) : i.variants[0]) ?? i.variants[0] ?? null;

    const usOriginalsMap = new Map<string, NonNullable<McpIssueRow["usOriginals"]>[0]>();
    for (const story of i.stories) {
      const parentIssue = story.parent?.issue;
      if (parentIssue) {
        const key = `${parentIssue.series?.title ?? ""}-${parentIssue.series?.volume ?? 0}-${parentIssue.number}`;
        if (!usOriginalsMap.has(key)) {
          usOriginalsMap.set(key, {
            title: parentIssue.title || parentIssue.series?.title || "",
            volume: Number(parentIssue.series?.volume ?? 0),
            number: parentIssue.number,
            releaseDate: formatDate(parentIssue.variants?.[0]?.releaseDate),
          });
        }
      }
    }

    return {
      id: Number(i.id),
      series: i.series?.title ?? "",
      seriesId: Number(i.fkSeries ?? 0),
      volume: Number(i.series?.volume ?? 0),
      publisher: i.series?.publisher?.name ?? "",
      number: i.number,
      title: i.title || null,
      format: v?.format ?? "",
      variant: v?.variantLabel || null,
      releaseDate: formatDate(v?.releaseDate),
      collected: i.variants.some((v) => v.collected === true),
      price: formatPrice(v?.price ?? null, v?.currency),
      flags: {
        isReprintOnly: i.isReprintOnly,
        hasFirstPrint: i.hasFirstPrint,
        hasOnlyPrint: i.hasOnlyPrint,
        hasExclusiveStory: i.hasExclusiveStory,
        hasOtherOnlyTb: i.hasOtherOnlyTb,
      },
      usOriginals: Array.from(usOriginalsMap.values()),
    };
  });

  return { data, nextCursor };
}

// ── get_series_details ───────────────────────────────────────────────────────

export async function mcpGetSeriesDetails(params: {
  series_id?: number;
  title?: string;
  publisher_pattern?: string;
  volume?: number;
}): Promise<McpSeriesDetails | null> {
  const series = await prisma.series.findFirst({
    where: {
      ...(params.series_id ? { id: BigInt(params.series_id) } : {}),
      ...(params.title
        ? { title: { contains: params.title, mode: "insensitive" } }
        : {}),
      ...(params.volume != null ? { volume: BigInt(params.volume) } : {}),
      publisher: buildPublisherWhere(params.publisher_pattern, undefined),
    },
    select: {
      id: true,
      title: true,
      volume: true,
      startYear: true,
      endYear: true,
      publisher: { select: { name: true } },
      issues: {
        select: {
          id: true,
          number: true,
          title: true,
          fkSeries: true,
          isReprintOnly: true,
          hasFirstPrint: true,
          hasOnlyPrint: true,
          hasExclusiveStory: true,
          hasOtherOnlyTb: true,
          variants: preferredVariantSelect,
        },
        orderBy: [{ numberNumeric: "asc" }, { number: "asc" }],
      },
    },
  });

  if (!series) return null;

  const total = series.issues.length;
  const collectedCount = series.issues.filter((i) => i.variants.some((v) => v.collected === true)).length;
  const missing = total - collectedCount;
  const pub = series.publisher?.name ?? "";

  const issueRows: McpIssueRow[] = series.issues.map((i) => {
    const v = i.variants[0] ?? null;
    return {
      id: Number(i.id),
      series: series.title ?? "",
      seriesId: Number(series.id),
      volume: Number(series.volume),
      publisher: pub,
      number: i.number,
      title: i.title || null,
      format: v?.format ?? "",
      variant: v?.variantLabel || null,
      releaseDate: formatDate(v?.releaseDate),
      collected: i.variants.some((v) => v.collected === true),
      price: formatPrice(v?.price ?? null, v?.currency),
      flags: {
        isReprintOnly: i.isReprintOnly,
        hasFirstPrint: i.hasFirstPrint,
        hasOnlyPrint: i.hasOnlyPrint,
        hasExclusiveStory: i.hasExclusiveStory,
        hasOtherOnlyTb: i.hasOtherOnlyTb,
      },
    };
  });

  return {
    id: Number(series.id),
    title: series.title ?? "",
    volume: Number(series.volume),
    publisher: pub,
    startYear: Number(series.startYear),
    endYear: series.endYear != null ? Number(series.endYear) : null,
    total,
    collected: collectedCount,
    missing,
    completionPercent: total > 0 ? Math.round((collectedCount / total) * 100) : 0,
    isComplete: total > 0 && missing === 0,
    issues: issueRows,
  };
}

// ── get_issue_details ────────────────────────────────────────────────────────

export async function mcpGetIssueDetails(issueId: number): Promise<McpIssueDetails | null> {
  const issue = await prisma.issue.findFirst({
    where: { id: BigInt(issueId) },
    select: {
      id: true,
      number: true,
      title: true,
      fkSeries: true,
      isReprintOnly: true,
      hasFirstPrint: true,
      hasOnlyPrint: true,
      hasExclusiveStory: true,
      hasOtherOnlyTb: true,
      series: {
        select: {
          title: true,
          volume: true,
          publisher: { select: { name: true } },
        },
      },
      variants: {
        ...preferredVariantSelect,
        select: {
          ...preferredVariantSelect.select,
          pages: true,
          isbn: true,
        },
      },
      stories: {
        select: {
          id: true,
          title: true,
          part: true,
          firstApp: true,
          onlyApp: true,
          fkParent: true,
        },
        orderBy: { number: "asc" },
      },
    },
  });

  if (!issue) return null;

  const v = issue.variants[0] ?? null;

  return {
    id: Number(issue.id),
    series: issue.series?.title ?? "",
    seriesId: Number(issue.fkSeries ?? 0),
    volume: Number(issue.series?.volume ?? 0),
    publisher: issue.series?.publisher?.name ?? "",
    number: issue.number,
    title: issue.title || null,
    format: v?.format ?? "",
    variant: v?.variantLabel || null,
    releaseDate: formatDate(v?.releaseDate),
    collected: issue.variants.some((v) => v.collected === true),
    price: formatPrice(v?.price ?? null, v?.currency),
    pages: v?.pages != null ? Number(v.pages) : null,
    isbn: v?.isbn || null,
    flags: {
      isReprintOnly: issue.isReprintOnly,
      hasFirstPrint: issue.hasFirstPrint,
      hasOnlyPrint: issue.hasOnlyPrint,
      hasExclusiveStory: issue.hasExclusiveStory,
      hasOtherOnlyTb: issue.hasOtherOnlyTb,
    },
    stories: issue.stories.map((s) => ({
      id: Number(s.id),
      title: s.title,
      part: s.part,
      isFirstApp: s.firstApp,
      isOnlyApp: s.onlyApp,
      isReprint: s.fkParent != null,
    })),
  };
}

// ── mcpSearchCatalog ────────────────────────────────────────────────────────

export async function mcpSearchCatalog(params: {
  query: string;
  scope?: "all" | "series" | "issue" | "publisher";
  us?: boolean;
  limit?: number;
}): Promise<McpSearchResult[]> {
  const rawQuery = params.query.trim();
  if (!rawQuery) return [];

  const limit = Math.min(Math.max(params.limit ?? 10, 1), 50);

  const normalized = rawQuery.replace(/[^a-zA-Z0-9äöüÄÖÜß]+/g, " ").trim();
  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const plainTsQuery = tokens.join(" ");
  const likePattern = `%${tokens.join("%")}%`;

  const nodeTypeFilter =
    params.scope && params.scope !== "all"
      ? Prisma.sql`AND si.node_type = ${params.scope}::shortbox."SearchIndexNodeType"`
      : Prisma.empty;

  const usFilter =
    params.us !== undefined
      ? Prisma.sql`AND si.us = ${params.us}`
      : Prisma.empty;

  const rows = await prisma.$queryRaw<Array<{
    source_id: bigint;
    node_type: "publisher" | "series" | "issue";
    label: string;
    url: string;
    publisher_name: string | null;
    series_title: string | null;
    series_volume: number | null;
    series_startyear: number | null;
    issue_number: string | null;
    issue_format: string | null;
    issue_variant: string | null;
    us: boolean;
  }>>(Prisma.sql`
    SELECT
      si.source_id,
      si.node_type,
      si.label,
      si.url,
      si.publisher_name,
      si.series_title,
      si.series_volume,
      si.series_startyear,
      si.issue_number,
      si.issue_format,
      si.issue_variant,
      si.us
    FROM shortbox.search_index si
    WHERE (
      si.search_tsv @@ plainto_tsquery('simple', unaccent(CAST(${plainTsQuery} AS text)))
      OR si.search_text ILIKE CAST(${likePattern} AS text)
    )
    ${nodeTypeFilter}
    ${usFilter}
    ORDER BY
      ts_rank_cd(si.search_tsv, plainto_tsquery('simple', unaccent(CAST(${plainTsQuery} AS text)))) DESC,
      similarity(si.search_text, unaccent(CAST(${plainTsQuery} AS text))) DESC,
      si.label ASC
    LIMIT CAST(${limit} AS integer)
  `);

  return rows.map((r) => ({
    id: Number(r.source_id),
    type: r.node_type,
    label: r.label,
    publisher: r.publisher_name,
    seriesTitle: r.series_title,
    volume: r.series_volume,
    startYear: r.series_startyear,
    issueNumber: r.issue_number,
    format: r.issue_format,
    variant: r.issue_variant,
    us: r.us,
    url: r.url,
  }));
}

// ── mcpResolveStoryPublications ─────────────────────────────────────────────

export async function mcpResolveStoryPublications(params: {
  issue_id: number;
}): Promise<McpStoryPublicationResult | null> {
  const issue = await prisma.issue.findFirst({
    where: { id: BigInt(params.issue_id) },
    select: {
      id: true,
      number: true,
      title: true,
      series: {
        select: {
          id: true,
          title: true,
          volume: true,
          publisher: { select: { name: true, original: true } },
        },
      },
      stories: {
        select: {
          id: true,
          title: true,
          number: true,
          part: true,
          parent: {
            select: {
              id: true,
              title: true,
              issue: {
                select: {
                  id: true,
                  number: true,
                  title: true,
                  series: {
                    select: {
                      id: true,
                      title: true,
                      volume: true,
                      publisher: { select: { name: true, original: true } },
                    },
                  },
                  variants: { select: { collected: true, format: true } },
                },
              },
              children: {
                select: {
                  id: true,
                  title: true,
                  issue: {
                    select: {
                      id: true,
                      number: true,
                      title: true,
                      series: {
                        select: {
                          id: true,
                          title: true,
                          volume: true,
                          publisher: { select: { name: true, original: true } },
                        },
                      },
                      variants: { select: { collected: true, format: true } },
                    },
                  },
                },
              },
            },
          },
          children: {
            select: {
              id: true,
              title: true,
              issue: {
                select: {
                  id: true,
                  number: true,
                  title: true,
                  series: {
                    select: {
                      id: true,
                      title: true,
                      volume: true,
                      publisher: { select: { name: true, original: true } },
                    },
                  },
                  variants: { select: { collected: true, format: true } },
                },
              },
            },
          },
          reprintedBy: {
            select: {
              id: true,
              title: true,
              issue: {
                select: {
                  id: true,
                  number: true,
                  title: true,
                  series: {
                    select: {
                      id: true,
                      title: true,
                      volume: true,
                      publisher: { select: { name: true, original: true } },
                    },
                  },
                  variants: { select: { collected: true, format: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!issue) return null;

  const isUs = issue.series?.publisher?.original ?? false;
  const sourceId = Number(issue.id);
  const matchMap = new Map<number, McpStoryPublicationMatch>();

  function registerMatch(
    targetIssue: {
      id: bigint;
      number: string;
      title: string | null;
      series: {
        id: bigint;
        title: string | null;
        volume: bigint;
        publisher: { name: string; original: boolean } | null;
      } | null;
      variants: Array<{ collected: boolean | null; format: string }>;
    },
    storyTitle: string,
  ) {
    const targetId = Number(targetIssue.id);
    if (targetId === sourceId) return;

    const existing = matchMap.get(targetId);
    const storyDesc = storyTitle.trim() || "Hauptgeschichte";

    if (existing) {
      if (!existing.matchingStories.includes(storyDesc)) {
        existing.matchingStories.push(storyDesc);
      }
    } else {
      const collected = targetIssue.variants.some((v) => v.collected === true);
      const uniqueFormats = Array.from(new Set(targetIssue.variants.map((v) => v.format).filter(Boolean)));

      matchMap.set(targetId, {
        issueId: targetId,
        series: targetIssue.series?.title ?? "",
        seriesId: Number(targetIssue.series?.id ?? 0),
        volume: Number(targetIssue.series?.volume ?? 0),
        publisher: targetIssue.series?.publisher?.name ?? "",
        number: targetIssue.number,
        title: targetIssue.title || null,
        isUs: targetIssue.series?.publisher?.original ?? false,
        collected,
        matchingStories: [storyDesc],
        formats: uniqueFormats,
      });
    }
  }

  for (const story of issue.stories) {
    const storyLabel = story.title || (story.part ? `Teil ${story.part}` : `Story #${story.number}`);

    if (isUs) {
      for (const child of story.children) {
        if (child.issue) registerMatch(child.issue, storyLabel);
      }
      for (const reprint of story.reprintedBy) {
        if (reprint.issue) registerMatch(reprint.issue, storyLabel);
      }
    } else {
      if (story.parent?.issue) {
        registerMatch(story.parent.issue, storyLabel);
      }
      if (story.parent?.children) {
        for (const sibling of story.parent.children) {
          if (sibling.issue) registerMatch(sibling.issue, storyLabel);
        }
      }
      for (const reprint of story.reprintedBy) {
        if (reprint.issue) registerMatch(reprint.issue, storyLabel);
      }
    }
  }

  const publications = Array.from(matchMap.values());
  publications.sort((a, b) => {
    if (a.collected !== b.collected) return a.collected ? -1 : 1;
    if (a.publisher !== b.publisher) return a.publisher.localeCompare(b.publisher);
    return a.series.localeCompare(b.series);
  });

  return {
    sourceIssue: {
      id: Number(issue.id),
      number: issue.number,
      title: issue.title || null,
      series: issue.series?.title ?? "",
      volume: Number(issue.series?.volume ?? 0),
      publisher: issue.series?.publisher?.name ?? "",
      isUs,
      storiesCount: issue.stories.length,
    },
    publications,
  };
}

// ── Deep Search Catalog ──────────────────────────────────────────────────────

export async function mcpSearchDeepCatalog(params: {
  query: string;
  types?: Array<"all" | "series" | "issue" | "character" | "arc" | "creator" | "story">;
  us?: boolean;
  limit?: number;
}): Promise<McpDeepSearchResult> {
  const query = params.query.trim();
  if (!query) {
    return {
      query: "",
      totalMatches: 0,
      characters: [],
      arcs: [],
      creators: [],
      stories: [],
      publications: [],
    };
  }

  const searchTypes = params.types && params.types.length > 0 ? params.types : ["all"];
  const isAll = searchTypes.includes("all");
  const limit = Math.min(Math.max(params.limit ?? 10, 1), 30);

  const [characters, arcs, creators, stories, publications] = await Promise.all([
    isAll || searchTypes.includes("character")
      ? prisma.appearance.findMany({
          where: { name: { contains: query, mode: "insensitive" } },
          take: limit,
          select: {
            id: true,
            name: true,
            type: true,
            _count: { select: { storyLinks: true } },
          },
          orderBy: { storyLinks: { _count: "desc" } },
        })
      : Promise.resolve([]),

    isAll || searchTypes.includes("arc")
      ? prisma.arc.findMany({
          where: { title: { contains: query, mode: "insensitive" } },
          take: limit,
          select: {
            id: true,
            title: true,
            _count: { select: { issues: true } },
          },
          orderBy: { issues: { _count: "desc" } },
        })
      : Promise.resolve([]),

    isAll || searchTypes.includes("creator")
      ? prisma.individual.findMany({
          where: { name: { contains: query, mode: "insensitive" } },
          take: limit,
          select: {
            id: true,
            name: true,
            storyLinks: { select: { type: true }, take: 10 },
            _count: { select: { storyLinks: true } },
          },
          orderBy: { storyLinks: { _count: "desc" } },
        })
      : Promise.resolve([]),

    isAll || searchTypes.includes("story")
      ? prisma.story.findMany({
          where: {
            title: { contains: query, mode: "insensitive" },
            NOT: { title: "" },
          },
          take: limit,
          select: {
            id: true,
            title: true,
            issue: {
              select: {
                id: true,
                number: true,
                series: {
                  select: {
                    title: true,
                    publisher: { select: { original: true } },
                  },
                },
              },
            },
          },
        })
      : Promise.resolve([]),

    isAll || searchTypes.includes("series") || searchTypes.includes("issue")
      ? mcpSearchCatalog({ query, us: params.us, limit })
      : Promise.resolve([]),
  ]);

  const formattedCharacters = characters.map((c) => ({
    id: Number(c.id),
    name: c.name,
    type: c.type,
    storyCount: c._count.storyLinks,
  }));

  const formattedArcs = arcs.map((a) => ({
    id: Number(a.id),
    title: a.title,
    issueCount: a._count.issues,
  }));

  const formattedCreators = creators.map((cr) => ({
    id: Number(cr.id),
    name: cr.name,
    types: Array.from(new Set(cr.storyLinks.map((sl) => sl.type).filter(Boolean))),
    issueCount: cr._count.storyLinks,
  }));

  const formattedStories = stories.map((s) => ({
    id: Number(s.id),
    title: s.title,
    issueId: Number(s.issue?.id ?? 0),
    seriesTitle: s.issue?.series?.title ?? "",
    issueNumber: s.issue?.number ?? "",
    isUs: s.issue?.series?.publisher?.original ?? false,
  }));

  const totalMatches =
    formattedCharacters.length +
    formattedArcs.length +
    formattedCreators.length +
    formattedStories.length +
    publications.length;

  return {
    query,
    totalMatches,
    characters: formattedCharacters,
    arcs: formattedArcs,
    creators: formattedCreators,
    stories: formattedStories,
    publications,
  };
}

// ── Storyline Chronology ─────────────────────────────────────────────────────

export async function mcpGetStorylineChronology(params: {
  arc_id?: number;
  title?: string;
}): Promise<McpStorylineChronologyResult | null> {
  const arc = await prisma.arc.findFirst({
    where: {
      ...(params.arc_id ? { id: BigInt(params.arc_id) } : {}),
      ...(params.title ? { title: { contains: params.title, mode: "insensitive" } } : {}),
    },
    include: {
      issues: {
        include: {
          issue: {
            include: {
              series: { include: { publisher: true } },
              variants: { select: { collected: true, releaseDate: true } },
              stories: {
                include: {
                  children: {
                    include: {
                      issue: {
                        include: {
                          series: { include: { publisher: true } },
                          variants: { select: { format: true, collected: true } },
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

  if (!arc) return null;

  const rawIssues = arc.issues.map((l) => l.issue);
  rawIssues.sort((a, b) => {
    const aNum = Number(a.numberNumeric ?? 0);
    const bNum = Number(b.numberNumeric ?? 0);
    if (a.series?.title === b.series?.title) return aNum - bNum;
    return (a.series?.title ?? "").localeCompare(b.series?.title ?? "");
  });

  let collectedCount = 0;

  const issueChronology = rawIssues.map((iss) => {
    const isDirectlyCollected = iss.variants.some((v) => v.collected === true);

    const deMap = new Map<number, {
      id: number;
      series: string;
      number: string;
      publisher: string;
      format: string;
      collected: boolean;
      storyTitle: string;
    }>();

    for (const story of iss.stories) {
      for (const child of story.children) {
        if (!child.issue) continue;
        const deIss = child.issue;
        const deId = Number(deIss.id);
        const isDeCollected = deIss.variants.some((v) => v.collected === true);
        const format = deIss.variants.map((v) => v.format).filter(Boolean)[0] || "Heft";

        if (!deMap.has(deId)) {
          deMap.set(deId, {
            id: deId,
            series: deIss.series?.title ?? "",
            number: deIss.number,
            publisher: deIss.series?.publisher?.name ?? "",
            format,
            collected: isDeCollected,
            storyTitle: child.title || "Comic Story",
          });
        }
      }
    }

    const germanEditions = Array.from(deMap.values());
    const isCollectedViaGerman = germanEditions.some((g) => g.collected);
    const isCollected = isDirectlyCollected || isCollectedViaGerman;
    if (isCollected) collectedCount++;

    const firstRelDate = iss.variants.find((v) => v.releaseDate)?.releaseDate ?? null;

    return {
      usIssue: {
        id: Number(iss.id),
        series: iss.series?.title ?? "",
        number: iss.number,
        title: iss.title || null,
        releaseDate: formatDate(firstRelDate),
      },
      isCollected,
      germanEditions,
    };
  });

  const total = issueChronology.length;
  const completionPercent = total > 0 ? Math.round((collectedCount / total) * 100) : 0;

  return {
    arc: {
      id: Number(arc.id),
      title: arc.title,
      type: "STORYARC",
    },
    totalIssues: total,
    collectedIssues: collectedCount,
    completionPercent,
    issues: issueChronology,
  };
}
