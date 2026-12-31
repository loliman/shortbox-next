import "server-only";

import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "../prisma/client";
import {
  linkCoverIndividuals,
  linkIssueArcs,
  linkIssueIndividuals,
  linkStoryAppearances,
  linkStoryIndividuals,
} from "./issues-write-links";
import { updateStoryFilterFlagsForIssue } from "./story-filter-write";
import { recalculatePreferredVariantForIssue } from "./issue-materialize-write";
import { parseIssuePageTitle, parseSeriesPageTitle } from "./marvel-crawler-parse";
import type { CrawledIssue, CrawledSeries } from "./marvel-crawler-types";
import type {
  LocalUsIssueSnapshot,
  LocalUsSeriesSnapshot,
  LocalUsVariantSnapshot,
} from "../../types/us-wiki";

type PrismaExecutor = Prisma.TransactionClient | PrismaClient;

function toDateString(value: Date | null | undefined): string {
  if (!value) return "";
  return value.toISOString().slice(0, 10);
}

function parseReleaseDate(value: string | null | undefined): Date | null {
  const trimmed = (value ?? "").trim();
  if (!trimmed || trimmed === "1900-01-01") return null;
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function pickPrimaryVariant<T extends { variantLabel: string | null }>(variants: T[]): T | null {
  if (variants.length === 0) return null;
  return (
    variants.find((v) => !v.variantLabel || v.variantLabel.trim() === "") ??
    variants[0]
  );
}

export async function loadLocalUsSeriesSnapshot(
  seriesId: bigint,
  executor: PrismaExecutor = prisma
): Promise<LocalUsSeriesSnapshot | null> {
  const row = await executor.series.findUnique({
    where: { id: seriesId },
    select: {
      id: true,
      title: true,
      volume: true,
      startYear: true,
      endYear: true,
      genre: true,
      wikiTitle: true,
      publisher: { select: { name: true } },
    },
  });

  if (!row) return null;

  return {
    id: String(row.id),
    title: row.title ?? "",
    volume: Number(row.volume),
    startYear: Number(row.startYear),
    endYear: Number(row.endYear ?? 0),
    genre: row.genre ?? "",
    publisherName: row.publisher?.name ?? "",
    wikiTitle: row.wikiTitle,
  };
}

export async function loadLocalUsIssueSnapshot(
  issueId: bigint,
  executor: PrismaExecutor = prisma
): Promise<LocalUsIssueSnapshot | null> {
  const row = await executor.issue.findUnique({
    where: { id: issueId },
    select: {
      id: true,
      number: true,
      legacyNumber: true,
      wikiTitle: true,
      variants: {
        orderBy: [{ id: "asc" }],
        select: {
          id: true,
          format: true,
          variantLabel: true,
          releaseDate: true,
          price: true,
          currency: true,
          covers: {
            orderBy: [{ number: "asc" }, { id: "asc" }],
            take: 1,
            select: {
              url: true,
              individuals: {
                select: {
                  type: true,
                  individual: { select: { name: true } },
                },
              },
            },
          },
        },
      },
      individuals: {
        select: {
          type: true,
          individual: { select: { name: true } },
        },
      },
      arcs: {
        select: {
          arc: { select: { title: true, type: true } },
        },
      },
      stories: {
        orderBy: [{ number: "asc" }, { id: "asc" }],
        select: {
          id: true,
          number: true,
          title: true,
          individuals: {
            select: {
              type: true,
              individual: { select: { name: true } },
            },
          },
          appearances: {
            select: {
              role: true,
              appearance: { select: { name: true, type: true } },
            },
          },
        },
      },
    },
  });

  if (!row) return null;

  const mapVariant = (v: (typeof row.variants)[number]): LocalUsVariantSnapshot => {
    const firstCover = v.covers[0];
    return {
      id: String(v.id),
      format: v.format ?? "",
      variantLabel: v.variantLabel ?? "",
      releaseDate: toDateString(v.releaseDate),
      price: v.price != null ? Number(v.price) : null,
      currency: v.currency ?? "",
      coverUrl: firstCover?.url ?? "",
      coverIndividuals: (firstCover?.individuals ?? [])
        .filter((ci) => ci.individual?.name)
        .map((ci) => ({ name: ci.individual!.name ?? "", type: ci.type ?? "" })),
    };
  };

  const primaryRaw = pickPrimaryVariant(row.variants);

  return {
    id: String(row.id),
    number: row.number,
    legacyNumber: row.legacyNumber ?? "",
    wikiTitle: row.wikiTitle,
    primaryVariant: primaryRaw ? mapVariant(primaryRaw) : null,
    variants: row.variants.map(mapVariant),
    individuals: row.individuals
      .filter((ii) => ii.individual?.name)
      .map((ii) => ({ name: ii.individual!.name ?? "", type: ii.type ?? "" })),
    arcs: row.arcs
      .filter((ia) => ia.arc?.title)
      .map((ia) => ({ title: ia.arc!.title ?? "", type: ia.arc!.type ?? "" })),
    stories: row.stories.map((s) => ({
      id: String(s.id),
      number: Number(s.number),
      title: s.title ?? "",
      individuals: s.individuals
        .filter((si) => si.individual?.name)
        .map((si) => ({ name: si.individual!.name ?? "", type: si.type ?? "" })),
      appearances: s.appearances
        .filter((sa) => sa.appearance?.name)
        .map((sa) => ({
          name: sa.appearance!.name ?? "",
          type: sa.appearance!.type ?? "",
          role: sa.role ?? "",
        })),
    })),
  };
}

export async function applySeriesWikiSnapshot(
  seriesId: bigint,
  crawled: CrawledSeries | null,
  meta: {
    renamed?: boolean;
    fandomWikiTitle?: string | null;
    fandomWikiRevId?: number | null;
    now: Date;
  },
  tx: PrismaExecutor
): Promise<void> {
  const data: Prisma.SeriesUpdateInput = {
    wikiCheckedAt: meta.now,
    updatedAt: meta.now,
  };

  if (meta.fandomWikiTitle) {
    data.wikiTitle = meta.fandomWikiTitle;
  }
  if (meta.fandomWikiRevId != null) {
    data.wikiRevId = BigInt(meta.fandomWikiRevId);
  }

  let targetTitle = crawled?.title?.trim() || "";
  let targetVolume = crawled?.volume && crawled.volume > 0 ? crawled.volume : 0;

  if (meta.renamed && meta.fandomWikiTitle) {
    const parsed = parseSeriesPageTitle(meta.fandomWikiTitle);
    if (parsed) {
      targetTitle = parsed.seriesTitle;
      targetVolume = parsed.volume;
    }
  }

  if (targetTitle && targetVolume > 0) {
    const current = await tx.series.findUnique({
      where: { id: seriesId },
      select: { fkPublisher: true },
    });
    if (current) {
      const conflict = await tx.series.findFirst({
        where: {
          id: { not: seriesId },
          fkPublisher: current.fkPublisher,
          title: targetTitle,
          volume: BigInt(targetVolume),
        },
        select: { id: true },
      });
      if (conflict) {
        throw new Error(
          `Serie "${targetTitle} (Vol. ${targetVolume})" existiert bereits (ID ${conflict.id}) – bitte manuell zusammenführen.`
        );
      }
    }
    data.title = targetTitle;
    data.volume = BigInt(targetVolume);
  }

  if (crawled) {
    if (typeof crawled.startyear === "number" && crawled.startyear > 0) {
      data.startYear = BigInt(crawled.startyear);
    }
    if (typeof crawled.endyear === "number" && crawled.endyear >= 0) {
      data.endYear = BigInt(crawled.endyear);
    }
    if (typeof crawled.genre === "string") {
      data.genre = crawled.genre;
    }
  }

  await tx.series.update({
    where: { id: seriesId },
    data,
  });

  if (crawled && typeof crawled.genre === "string") {
    const genres = crawled.genre
      .split(",")
      .map((g) => g.trim())
      .filter(Boolean);
    await tx.seriesGenre.deleteMany({ where: { fkSeries: seriesId } });
    if (genres.length > 0) {
      await tx.seriesGenre.createMany({
        data: genres.map((genre) => ({ fkSeries: seriesId, genre })),
      });
    }
  }
}

async function upsertVariantCover(
  variantId: bigint,
  cover: CrawledIssue["cover"],
  now: Date,
  tx: PrismaExecutor
): Promise<void> {
  if (!cover) return;
  const coverUrl = (cover.url ?? "").trim();
  const coverIndividuals = cover.individuals ?? [];
  if (!coverUrl && coverIndividuals.length === 0) return;

  let existingCover = await tx.cover.findFirst({
    where: { fkVariant: variantId, number: BigInt(1) },
    orderBy: [{ id: "asc" }],
    select: { id: true, url: true },
  });

  if (!existingCover) {
    existingCover = await tx.cover.create({
      data: {
        fkVariant: variantId,
        number: BigInt(1),
        url: coverUrl,
        addInfo: "",
        createdAt: now,
        updatedAt: now,
      },
      select: { id: true, url: true },
    });
  } else if (coverUrl && coverUrl !== existingCover.url) {
    await tx.cover.update({
      where: { id: existingCover.id },
      data: { url: coverUrl, updatedAt: now },
    });
  }

  if (coverIndividuals.length > 0) {
    await tx.coverIndividual.deleteMany({ where: { fkCover: existingCover.id } });
    await linkCoverIndividuals(existingCover.id, coverIndividuals, tx);
  }
}

export async function applyIssueWikiSnapshot(
  issueId: bigint,
  crawled: CrawledIssue | null,
  meta: {
    renamed?: boolean;
    fandomWikiTitle?: string | null;
    fandomWikiRevId?: number | null;
    now: Date;
  },
  tx: PrismaExecutor
): Promise<void> {
  const issueRow = await tx.issue.findUnique({
    where: { id: issueId },
    select: { id: true, fkSeries: true, number: true },
  });
  if (!issueRow) {
    throw new Error(`Issue ${issueId} nicht gefunden`);
  }

  const issueData: Prisma.IssueUpdateInput = {
    wikiCheckedAt: meta.now,
    updatedAt: meta.now,
  };

  if (meta.fandomWikiTitle) {
    issueData.wikiTitle = meta.fandomWikiTitle;
  }
  if (meta.fandomWikiRevId != null) {
    issueData.wikiRevId = BigInt(meta.fandomWikiRevId);
  }

  if (meta.renamed && meta.fandomWikiTitle) {
    const parsedIssue = parseIssuePageTitle(meta.fandomWikiTitle);
    const nextNumber = parsedIssue?.issueNumber?.trim();
    if (nextNumber && nextNumber !== issueRow.number) {
      if (issueRow.fkSeries != null) {
        const duplicate = await tx.issue.findFirst({
          where: {
            id: { not: issueId },
            fkSeries: issueRow.fkSeries,
            number: nextNumber,
          },
          select: { id: true },
        });
        if (duplicate) {
          throw new Error(
            `Ausgabe #${nextNumber} existiert bereits in dieser Serie (ID ${duplicate.id}) – bitte manuell zusammenführen.`
          );
        }
      }
      issueData.number = nextNumber;
    }
  }

  if (crawled) {
    if (typeof crawled.legacyNumber === "string") {
      issueData.legacyNumber = crawled.legacyNumber;
    }
  }

  await tx.issue.update({
    where: { id: issueId },
    data: issueData,
  });

  if (!crawled) return;

  // 1. Primary Variant (update metadata without touching collected/verified/isbn/pages/etc.)
  const existingVariants = await tx.variant.findMany({
    where: { fkIssue: issueId },
    orderBy: [{ id: "asc" }],
    select: { id: true, format: true, variantLabel: true },
  });
  let primaryVariant = pickPrimaryVariant(existingVariants);

  const parsedDate = parseReleaseDate(crawled.releasedate);
  const priceVal =
    typeof crawled.price === "number" && Number.isFinite(crawled.price) && crawled.price > 0
      ? crawled.price
      : undefined;
  const currencyVal = (crawled.currency ?? "").trim() || undefined;

  if (!primaryVariant) {
    primaryVariant = await tx.variant.create({
      data: {
        fkIssue: issueId,
        format: (crawled.format ?? "").trim() || "Comic",
        variantLabel: "",
        releaseDate: parsedDate,
        price: priceVal ?? null,
        currency: currencyVal ?? "USD",
        createdAt: meta.now,
        updatedAt: meta.now,
      },
      select: { id: true, format: true, variantLabel: true },
    });
  } else {
    await tx.variant.update({
      where: { id: primaryVariant.id },
      data: {
        ...(parsedDate ? { releaseDate: parsedDate } : {}),
        ...(priceVal !== undefined ? { price: priceVal } : {}),
        ...(currencyVal !== undefined ? { currency: currencyVal } : {}),
        updatedAt: meta.now,
      },
    });
  }

  await upsertVariantCover(primaryVariant.id, crawled.cover, meta.now, tx);

  // 2. Additional Variants (match by variantLabel, never delete existing variants)
  const remoteVariants = Array.isArray(crawled.variants)
    ? (crawled.variants as CrawledIssue[])
    : [];
  const variantByLabel = new Map<string, { id: bigint; format: string }>();
  for (const v of existingVariants) {
    const labelKey = (v.variantLabel ?? "").trim().toLowerCase();
    if (labelKey) variantByLabel.set(labelKey, { id: v.id, format: v.format });
  }

  for (const rv of remoteVariants) {
    const label = (rv.variant ?? "").trim();
    if (!label) continue;
    const key = label.toLowerCase();
    const rvDate = parseReleaseDate(rv.releasedate);
    const rvPrice =
      typeof rv.price === "number" && Number.isFinite(rv.price) && rv.price > 0
        ? rv.price
        : undefined;
    const rvCurrency = (rv.currency ?? "").trim() || undefined;

    let targetVariant = variantByLabel.get(key);
    if (!targetVariant) {
      const createdVar = await tx.variant.create({
        data: {
          fkIssue: issueId,
          format: (rv.format ?? "").trim() || primaryVariant.format || "Comic",
          variantLabel: label,
          releaseDate: rvDate,
          price: rvPrice ?? null,
          currency: rvCurrency ?? currencyVal ?? "USD",
          createdAt: meta.now,
          updatedAt: meta.now,
        },
        select: { id: true, format: true },
      });
      targetVariant = createdVar;
      variantByLabel.set(key, createdVar);
    } else {
      await tx.variant.update({
        where: { id: targetVariant.id },
        data: {
          ...(rvDate ? { releaseDate: rvDate } : {}),
          ...(rvPrice !== undefined ? { price: rvPrice } : {}),
          ...(rvCurrency !== undefined ? { currency: rvCurrency } : {}),
          updatedAt: meta.now,
        },
      });
    }

    await upsertVariantCover(targetVariant.id, rv.cover, meta.now, tx);
  }

  // 3. Issue-level individuals & arcs
  await tx.issueIndividual.deleteMany({ where: { fkIssue: issueId } });
  if (crawled.individuals && crawled.individuals.length > 0) {
    await linkIssueIndividuals(issueId, crawled.individuals, tx);
  }

  await tx.issueArc.deleteMany({ where: { fkIssue: issueId } });
  if (crawled.arcs && crawled.arcs.length > 0) {
    await linkIssueArcs(issueId, crawled.arcs, tx);
  }

  // 4. Stories: match by number and update in-place to preserve fkParent/fkReprint links!
  const existingStories = await tx.story.findMany({
    where: { fkIssue: issueId },
    orderBy: [{ number: "asc" }, { id: "asc" }],
    select: {
      id: true,
      number: true,
      _count: { select: { children: true, reprintedBy: true } },
    },
  });

  const existingByNum = new Map<number, (typeof existingStories)[number]>();
  for (const s of existingStories) {
    const num = Number(s.number);
    if (!existingByNum.has(num)) existingByNum.set(num, s);
  }

  const seenNumbers = new Set<number>();
  for (const rs of crawled.stories ?? []) {
    seenNumbers.add(rs.number);
    const existing = existingByNum.get(rs.number);

    let storyId: bigint;
    if (existing) {
      await tx.story.update({
        where: { id: existing.id },
        data: {
          title: rs.title ?? "",
          updatedAt: meta.now,
        },
      });
      storyId = existing.id;
    } else {
      const created = await tx.story.create({
        data: {
          fkIssue: issueId,
          number: BigInt(rs.number),
          title: rs.title ?? "",
          addInfo: "",
          part: "",
          createdAt: meta.now,
          updatedAt: meta.now,
        },
        select: { id: true },
      });
      storyId = created.id;
    }

    await tx.storyIndividual.deleteMany({ where: { fkStory: storyId } });
    if (rs.individuals && rs.individuals.length > 0) {
      await linkStoryIndividuals(Number(storyId), rs.individuals, tx);
    }

    await tx.storyAppearance.deleteMany({ where: { fkStory: storyId } });
    if (rs.appearances && rs.appearances.length > 0) {
      await linkStoryAppearances(Number(storyId), rs.appearances, tx);
    }
  }

  // Only delete removed story numbers if no DE/reprint story references them
  for (const es of existingStories) {
    if (seenNumbers.has(Number(es.number))) continue;
    if (es._count.children > 0 || es._count.reprintedBy > 0) continue;
    await tx.storyIndividual.deleteMany({ where: { fkStory: es.id } });
    await tx.storyAppearance.deleteMany({ where: { fkStory: es.id } });
    await tx.story.delete({ where: { id: es.id } });
  }

  await updateStoryFilterFlagsForIssue(Number(issueId), tx);
  await recalculatePreferredVariantForIssue(issueId, tx);
}
