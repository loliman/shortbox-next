import "server-only";

import { prisma } from "../../prisma/client";
import { formatDate, formatPrice } from "./helpers";
import type {
  McpIssueCollectionStatus,
  McpSeriesCollectionStatus,
  McpUpgradeCandidate,
  McpUsRunCoverageRaw,
} from "./types";

// ── get_collection_stats ──────────────────────────────────────────────────────

export async function mcpGetCollectionStats() {
  const [totalIssues, collectedIssues, publisherStats] = await Promise.all([
    prisma.issue.count({
      where: { series: { publisher: { original: false } } },
    }),
    prisma.issue.count({
      where: {
        variants: {
          some: { collected: true },
        },
        series: { publisher: { original: false } },
      },
    }),
    prisma.publisher.findMany({
      where: { original: false },
      select: {
        name: true,
        issues: {
          select: {
            variants: {
              select: {
                collected: true,
              },
            },
          },
        },
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const byPublisher = publisherStats
    .map((pub) => {
      const issueStates = pub.issues.map((issue) =>
        issue.variants.some((v) => v.collected === true),
      );
      const total = issueStates.length;
      const collected = issueStates.filter((c) => c).length;

      return {
        publisher: pub.name,
        total,
        collected,
        missing: total - collected,
      };
    })
    .filter((p) => p.total > 0)
    .sort((a, b) => b.collected - a.collected);

  return {
    summary: {
      totalIssues,
      collectedIssues,
      missingIssues: totalIssues - collectedIssues,
      completionPercent:
        totalIssues > 0 ? Math.round((collectedIssues / totalIssues) * 100) : 0,
    },
    byPublisher,
  };
}

// ── find_duplicate_variants ───────────────────────────────────────────────────

interface FindDuplicateVariantsParams {
  publisher_pattern?: string;
}

export async function mcpFindDuplicateVariants(params: FindDuplicateVariantsParams) {
  const collectedIssues = await prisma.issue.findMany({
    where: {
      variants: {
        some: {
          collected: true,
        },
      },
      series: {
        publisher: {
          original: false,
          ...(params.publisher_pattern
            ? { name: { contains: params.publisher_pattern, mode: "insensitive" } }
            : {}),
        },
      },
    },
    select: {
      id: true,
      number: true,
      title: true,
      fkSeries: true,
      series: {
        select: {
          title: true,
          volume: true,
          publisher: { select: { name: true } },
        },
      },
      variants: {
        where: {
          collected: true,
        },
        select: {
          id: true,
          format: true,
          variantLabel: true,
          releaseDate: true,
          price: true,
          currency: true,
        },
        orderBy: [
          { format: "asc" },
          { variantLabel: "asc" },
        ],
      },
    },
    orderBy: [
      { series: { publisher: { name: "asc" } } },
      { series: { title: "asc" } },
      { numberNumeric: "asc" },
    ],
  });

  const duplicateGroups = collectedIssues
    .filter((issue) => issue.variants.length > 1)
    .map((issue) => ({
      series: issue.series?.title ?? "",
      volume: Number(issue.series?.volume ?? 0),
      publisher: issue.series?.publisher?.name ?? "",
      number: issue.number,
      collectedEditions: issue.variants.map((v) => ({
        id: Number(v.id),
        format: v.format,
        variant: v.variantLabel || null,
        title: issue.title || null,
        releaseDate: v.releaseDate?.toISOString().slice(0, 10) ?? null,
        price: formatPrice(v.price, v.currency),
      })),
    }));

  return {
    totalGroups: duplicateGroups.length,
    totalSellableEditions: duplicateGroups.reduce((sum, g) => sum + g.collectedEditions.length - 1, 0),
    note: "Pro Gruppe kannst du mindestens eine Ausgabe verkaufen.",
    groups: duplicateGroups,
  };
}

// ── find_sellable_reprints ─────────────────────────────────────────────────────

interface FindSellableReprintsParams {
  publisher_pattern?: string;
  exclude_formats?: string[];
  exclude_complete_series?: boolean;
  limit?: number;
}

export async function mcpFindSellableReprints(params: FindSellableReprintsParams) {
  const limit = Math.min(params.limit ?? 100, 200);

  let excludeSeriesIds: Set<string> | undefined;
  if (params.exclude_complete_series) {
    const allSeries = await prisma.series.findMany({
      where: {
        publisher: {
          original: false,
          ...(params.publisher_pattern
            ? { name: { contains: params.publisher_pattern, mode: "insensitive" } }
            : {}),
        },
      },
      select: {
        id: true,
        issues: {
          select: {
            variants: {
              select: {
                collected: true,
              },
            },
          },
        },
      },
    });
    excludeSeriesIds = new Set(
      allSeries
        .filter((s) => s.issues.length > 0 && s.issues.every((i) => i.variants.some((v) => v.collected === true)))
        .map((s) => String(s.id)),
    );
  }

  const issues = await prisma.issue.findMany({
    where: {
      isReprintOnly: true,
      hasFirstPrint: false,
      series: {
        publisher: {
          original: false,
          ...(params.publisher_pattern
            ? { name: { contains: params.publisher_pattern, mode: "insensitive" } }
            : {}),
        },
      },
      variants: {
        some: {
          collected: true,
          ...(params.exclude_formats?.length
            ? { NOT: { format: { in: params.exclude_formats } } }
            : {}),
        },
      },
    },
    select: {
      id: true,
      number: true,
      title: true,
      fkSeries: true,
      series: {
        select: {
          title: true,
          volume: true,
          publisher: { select: { name: true } },
        },
      },
      variants: {
        where: {
          collected: true,
          ...(params.exclude_formats?.length
            ? { NOT: { format: { in: params.exclude_formats } } }
            : {}),
        },
        select: {
          id: true,
          format: true,
          variantLabel: true,
          releaseDate: true,
          price: true,
          currency: true,
        },
      },
    },
    orderBy: [
      { series: { publisher: { name: "asc" } } },
      { series: { title: "asc" } },
      { numberNumeric: "asc" },
    ],
    take: limit,
  });

  const filteredIssues = excludeSeriesIds
    ? issues.filter((i) => !excludeSeriesIds!.has(String(i.fkSeries)))
    : issues;

  interface FlattenedItem {
    id: number;
    series: string;
    volume: number;
    publisher: string;
    number: string;
    title: string | null;
    format: string;
    variant: string | null;
    releaseDate: string | null;
    price: string | null;
  }

  const items: FlattenedItem[] = [];

  for (const issue of filteredIssues) {
    const pub = issue.series?.publisher?.name ?? "Unbekannt";
    const seriesTitle = issue.series?.title ?? "";
    const seriesVolume = Number(issue.series?.volume ?? 0);

    for (const v of issue.variants) {
      items.push({
        id: Number(v.id),
        series: seriesTitle,
        volume: seriesVolume,
        publisher: pub,
        number: issue.number,
        title: issue.title || null,
        format: v.format,
        variant: v.variantLabel || null,
        releaseDate: v.releaseDate?.toISOString().slice(0, 10) ?? null,
        price: formatPrice(v.price, v.currency),
      });
    }
  }

  const byPublisher = new Map<string, FlattenedItem[]>();
  for (const item of items) {
    const pub = item.publisher;
    if (!byPublisher.has(pub)) byPublisher.set(pub, []);
    byPublisher.get(pub)!.push(item);
  }

  const grouped = Array.from(byPublisher.entries()).map(([publisher, publisherItems]) => ({
    publisher,
    count: publisherItems.length,
    issues: publisherItems,
  }));

  return {
    totalSellable: items.length,
    note: "Alle gelisteten Hefte sind vollständige Nachdrucke ohne Erstveröffentlichungen. Hardcover wurden ggf. ausgeschlossen. Vollständig gesammelte Serien wurden ggf. ausgeschlossen.",
    byPublisher: grouped,
  };
}

// ── mcpCheckCollectionStatus ────────────────────────────────────────────────

export async function mcpCheckCollectionStatus(params: {
  issue_id?: number;
  series_id?: number;
}): Promise<McpIssueCollectionStatus | McpSeriesCollectionStatus | null> {
  if (params.issue_id != null) {
    const issue = await prisma.issue.findFirst({
      where: { id: BigInt(params.issue_id) },
      select: {
        id: true,
        number: true,
        title: true,
        isReprintOnly: true,
        hasFirstPrint: true,
        hasOnlyPrint: true,
        series: {
          select: {
            id: true,
            title: true,
            volume: true,
            startYear: true,
            publisher: { select: { name: true, original: true } },
          },
        },
        variants: {
          select: {
            id: true,
            format: true,
            variantLabel: true,
            releaseDate: true,
            price: true,
            currency: true,
            collected: true,
          },
          orderBy: [{ format: "asc" }, { variantLabel: "asc" }],
        },
      },
    });

    if (!issue) return null;

    const collectedVariants = issue.variants.filter((v) => v.collected === true);
    return {
      type: "issue",
      id: Number(issue.id),
      number: issue.number,
      title: issue.title || null,
      series: issue.series?.title ?? "",
      seriesId: Number(issue.series?.id ?? 0),
      volume: Number(issue.series?.volume ?? 0),
      publisher: issue.series?.publisher?.name ?? "",
      isUs: issue.series?.publisher?.original ?? false,
      collected: collectedVariants.length > 0,
      collectedVariants: collectedVariants.map((v) => ({
        id: Number(v.id),
        format: v.format,
        variantLabel: v.variantLabel || null,
        price: formatPrice(v.price, v.currency),
        releaseDate: formatDate(v.releaseDate),
      })),
      allVariantsCount: issue.variants.length,
      flags: {
        isReprintOnly: issue.isReprintOnly,
        hasFirstPrint: issue.hasFirstPrint,
        hasOnlyPrint: issue.hasOnlyPrint,
      },
    };
  }

  if (params.series_id != null) {
    const series = await prisma.series.findFirst({
      where: { id: BigInt(params.series_id) },
      select: {
        id: true,
        title: true,
        volume: true,
        startYear: true,
        endYear: true,
        publisher: { select: { name: true, original: true } },
        issues: {
          select: {
            id: true,
            number: true,
            variants: {
              select: { collected: true },
            },
          },
          orderBy: [{ numberNumeric: "asc" }, { number: "asc" }],
        },
      },
    });

    if (!series) return null;

    const total = series.issues.length;
    const collectedIssues = series.issues.filter((i) => i.variants.some((v) => v.collected === true));
    const missingIssues = series.issues.filter((i) => !i.variants.some((v) => v.collected === true));
    const collectedCount = collectedIssues.length;
    const missingCount = missingIssues.length;
    const completionPercent = total > 0 ? Math.round((collectedCount / total) * 1000) / 10 : 0;

    return {
      type: "series",
      id: Number(series.id),
      title: series.title ?? "",
      volume: Number(series.volume),
      startYear: Number(series.startYear),
      endYear: series.endYear != null ? Number(series.endYear) : null,
      publisher: series.publisher?.name ?? "",
      isUs: series.publisher?.original ?? false,
      totalIssues: total,
      collectedCount,
      missingCount,
      completionPercent,
      isComplete: total > 0 && missingCount === 0,
      missingNumbers: missingIssues.map((i) => i.number),
      collectedNumbers: collectedIssues.map((i) => i.number),
    };
  }

  return null;
}

// ── US Run Coverage ──────────────────────────────────────────────────────────

export async function mcpAnalyzeUsRunCoverage(params: {
  us_series_id?: number;
  us_series_title?: string;
  start_number?: number;
  end_number?: number;
}): Promise<McpUsRunCoverageRaw | null> {
  const series = await prisma.series.findFirst({
    where: {
      ...(params.us_series_id ? { id: BigInt(params.us_series_id) } : {}),
      ...(params.us_series_title
        ? { title: { contains: params.us_series_title, mode: "insensitive" } }
        : {}),
      publisher: { original: true },
    },
    include: { publisher: true },
  });

  if (!series) return null;

  const issues = await prisma.issue.findMany({
    where: {
      fkSeries: series.id,
      ...(params.start_number != null
        ? { numberNumeric: { gte: params.start_number } }
        : {}),
      ...(params.end_number != null
        ? { numberNumeric: { lte: params.end_number } }
        : {}),
    },
    orderBy: { numberNumeric: "asc" },
    include: {
      variants: { select: { collected: true } },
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
  });

  const collectedNumbers: string[] = [];
  const availableUncollectedNumbers: string[] = [];
  const neverTranslatedNumbers: string[] = [];

  const details = issues.map((iss) => {
    const isDirectlyCollected = iss.variants.some((v) => v.collected === true);

    const deMap = new Map<number, {
      issueId: number;
      series: string;
      number: string;
      publisher: string;
      format: string;
      collected: boolean;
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
            issueId: deId,
            series: deIss.series?.title ?? "",
            number: deIss.number,
            publisher: deIss.series?.publisher?.name ?? "",
            format,
            collected: isDeCollected,
          });
        }
      }
    }

    const germanPublications = Array.from(deMap.values());
    const hasGermanPublication = germanPublications.length > 0;
    const isGermanCollected = germanPublications.some((g) => g.collected);

    let status: "COLLECTED" | "AVAILABLE_UNCOLLECTED" | "NEVER_TRANSLATED";
    if (isDirectlyCollected || isGermanCollected) {
      status = "COLLECTED";
      collectedNumbers.push(iss.number);
    } else if (hasGermanPublication) {
      status = "AVAILABLE_UNCOLLECTED";
      availableUncollectedNumbers.push(iss.number);
    } else {
      status = "NEVER_TRANSLATED";
      neverTranslatedNumbers.push(iss.number);
    }

    return {
      usNumber: iss.number,
      status,
      germanPublications,
    };
  });

  return {
    usSeries: {
      id: Number(series.id),
      title: series.title ?? "",
      publisher: series.publisher?.name ?? "",
    },
    runRange: {
      start: String(params.start_number ?? (issues[0]?.number ?? "")),
      end: String(params.end_number ?? (issues[issues.length - 1]?.number ?? "")),
      totalRequested: issues.length,
    },
    collectedNumbers,
    availableUncollectedNumbers,
    neverTranslatedNumbers,
    details,
  };
}

// ── Upgrade Candidates ───────────────────────────────────────────────────────

export async function mcpFindUpgradeCandidates(params: {
  publisher_pattern?: string;
  limit?: number;
}): Promise<McpUpgradeCandidate[]> {
  const limit = Math.min(Math.max(params.limit ?? 50, 1), 200);

  const issues = await prisma.issue.findMany({
    where: {
      ...(params.publisher_pattern
        ? {
            series: {
              publisher: {
                name: { contains: params.publisher_pattern, mode: "insensitive" },
              },
            },
          }
        : {}),
      variants: {
        some: {
          collected: true,
          format: { in: ["Softcover", "Heft", "Taschenbuch", "Prestige"] },
        },
      },
    },
    take: limit * 2,
    include: {
      series: { include: { publisher: true } },
      variants: true,
    },
  });

  const candidates: McpUpgradeCandidate[] = [];

  for (const iss of issues) {
    const owned = iss.variants.find(
      (v) => v.collected === true && ["Softcover", "Heft", "Taschenbuch", "Prestige"].includes(v.format),
    );
    if (!owned) continue;

    const upgrade = iss.variants.find(
      (v) =>
        v.collected !== true &&
        (v.format === "Hardcover" || (v.variantLabel && v.variantLabel.toLowerCase().includes("hardcover"))),
    );

    if (upgrade) {
      candidates.push({
        issueId: Number(iss.id),
        series: iss.series?.title ?? "",
        seriesId: Number(iss.series?.id ?? 0),
        number: iss.number,
        publisher: iss.series?.publisher?.name ?? "",
        ownedVariant: {
          id: Number(owned.id),
          format: owned.format,
          variantLabel: owned.variantLabel,
          price: formatPrice(owned.price, owned.currency),
        },
        upgradeVariant: {
          id: Number(upgrade.id),
          format: upgrade.format,
          variantLabel: upgrade.variantLabel,
          price: formatPrice(upgrade.price, upgrade.currency),
          limitation: upgrade.limitation != null ? Number(upgrade.limitation) : null,
          isbn: upgrade.isbn,
        },
      });

      if (candidates.length >= limit) break;
    }
  }

  return candidates;
}
