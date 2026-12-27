import { Prisma, type PrismaClient } from "@prisma/client";
import "server-only";

import { prisma } from "../prisma/client";
import { recalculatePreferredVariantForIssue } from "./issue-materialize-write";
import { MarvelCrawlerService } from "./marvel-crawler";
import { normalizeWikiTitleForComparison } from "./marvel-crawler-parse";
import {
  linkCoverIndividuals,
  linkIssueArcs,
  linkIssueIndividuals,
  linkStoryAppearances,
  linkStoryIndividuals,
} from "./issues-write-links";
import {
  coerceReleaseDateForDb,
  normalizeDbIds,
  normalizeFloat,
  normalizeOptionalText,
  normalizeStoryTitleKey,
  normalizeText,
} from "./issues-write-shared";

type PrismaExecutor = Prisma.TransactionClient | PrismaClient;

export type StoryParentIssueRef = {
  number?: string | null;
  series?: {
    title?: string | null;
    volume?: number | null;
  };
};

export type StoryParentRef = {
  number?: number | null;
  issue?: StoryParentIssueRef;
};

export type StoryIndividualInput = {
  name?: string | null;
  type?: string | string[] | null;
};

export type StoryAppearanceInput = {
  name?: string | null;
  type?: string | null;
  role?: string | null;
};

export type CrawledNamedType = {
  name?: string;
  type?: string | string[];
};

export type CrawledArcLike = {
  title?: string;
  type?: string;
};

export type CrawledAppearanceLike = {
  name?: string;
  type?: string;
  role?: string;
};

export type CrawledCoverLike = {
  number?: number;
  url?: string;
  individuals?: CrawledNamedType[];
};

export type CrawledStoryLike = {
  number?: number;
  title?: string;
  addinfo?: string;
  part?: string;
  individuals?: CrawledNamedType[];
  appearances?: CrawledAppearanceLike[];
};

export type CrawledVariantLike = {
  number?: string;
  legacyNumber?: string;
  format?: string;
  variant?: string;
  releasedate?: string;
  price?: number;
  currency?: string;
  cover?: CrawledCoverLike;
};

export type CrawledIssueLike = {
  legacyNumber?: string;
  releasedate?: string;
  price?: number;
  currency?: string;
  wikiPageId?: number;
  wikiTitle?: string;
  wikiRevId?: number;
  cover?: CrawledCoverLike;
  stories?: CrawledStoryLike[];
  individuals?: CrawledNamedType[];
  arcs?: CrawledArcLike[];
  variants?: CrawledVariantLike[];
  collectedIssues?: Array<{
    number?: string;
    storyTitle?: string;
    series?: {
      title?: string;
      volume?: number;
    };
  }>;
  containedIssues?: Array<{
    number?: string;
    storyTitle?: string;
    series?: {
      title?: string;
      volume?: number;
    };
  }>;
};

export type StoryInput = {
  number?: number | null;
  title?: string | null;
  addinfo?: string | null;
  part?: string | null;
  individuals?: StoryIndividualInput[];
  appearances?: StoryAppearanceInput[];
  parent?: StoryParentRef;
};

export type ParentIssueRef = {
  issueId: bigint;
  storyTitle?: string;
};

export type ParentIssueCache = Map<string, ParentIssueRef[]>;

export type ParentIssueLookup = {
  title: string;
  volume: number;
  number: string;
};

export type CrawledSeriesSnapshot = {
  publisherName?: string;
  title: string;
  volume: number;
  startyear?: number;
  endyear?: number;
  wikiPageId?: number;
  wikiTitle?: string;
  wikiRevId?: number;
};

export type ParentIssueResolution =
  | {
      kind: "refs";
      refs: ParentIssueRef[];
    }
  | {
      kind: "contained";
      items: Array<{
        lookup: ParentIssueLookup;
        storyTitle?: string;
      }>;
    }
  | {
      kind: "issue";
      crawledSeries: CrawledSeriesSnapshot;
      crawledIssue: CrawledIssueLike;
    };

export type ParentIssuePreflightCache = Map<string, Promise<ParentIssueResolution>>;

const crawler = new MarvelCrawlerService();

export async function prepareParentIssuePreflight(item: { stories?: StoryInput[] }) {
  const preflightCache: ParentIssuePreflightCache = new Map();
  const stories = Array.isArray(item.stories) ? item.stories : [];

  for (const story of stories) {
    const parentLookup = readStoryParentLookup(story);
    if (!parentLookup) continue;
    await resolveParentIssuePreflight(parentLookup, preflightCache);
  }

  return preflightCache;
}

export async function syncStoriesFromParentRefs(
  issueId: number,
  item: { stories?: StoryInput[] },
  executor: PrismaExecutor,
  parentIssueCache: ParentIssueCache = new Map(),
  preflightCache?: ParentIssuePreflightCache,
) {
  const inputStories = Array.isArray(item.stories) ? item.stories : [];

  const existingStories = await executor.story.findMany({
    where: { fkIssue: BigInt(issueId) },
    orderBy: [{ number: "asc" }, { id: "asc" }],
    select: { id: true, fkParent: true },
  });

  const oldParentStoryIds = existingStories
    .map((story) => Number(story.fkParent || 0))
    .filter((id) => id > 0);
  const oldUsParentStoryIds = await filterUsParentStoryIds(oldParentStoryIds, executor);
  const newlyLinkedParentStoryIds = new Set<number>();
  const existingStoryIds = existingStories.map((story) => story.id);

  if (existingStoryIds.length > 0) {
    await executor.story.updateMany({
      where: { fkParent: { in: existingStoryIds } },
      data: { fkParent: null },
    });
    await executor.story.updateMany({
      where: { fkReprint: { in: existingStoryIds } },
      data: { fkReprint: null },
    });
    await executor.storyAppearance.deleteMany({
      where: { fkStory: { in: existingStoryIds } },
    });
    await executor.storyIndividual.deleteMany({
      where: { fkStory: { in: existingStoryIds } },
    });
    await executor.story.deleteMany({
      where: { id: { in: existingStoryIds } },
    });
  }

  if (inputStories.length === 0) {
    return Array.from(oldUsParentStoryIds);
  }

  let nextStoryNumber = 1;

  for (const story of inputStories) {
    const requestedStoryNumber = Number(story.number || 0);
    const resolvedStoryNumber = requestedStoryNumber > 0 ? requestedStoryNumber : nextStoryNumber++;
    if (resolvedStoryNumber >= nextStoryNumber) nextStoryNumber = resolvedStoryNumber + 1;

    const selectedParentStories = await resolveParentStoriesForInputStory(
      story,
      parentIssueCache,
      executor,
      preflightCache,
    );

    if (selectedParentStories.length === 0) {
      await createLinkedStoryRow(issueId, resolvedStoryNumber, story, null, newlyLinkedParentStoryIds, executor);
      continue;
    }

    for (const parentStory of selectedParentStories) {
      await createLinkedStoryRow(
        issueId,
        resolvedStoryNumber,
        story,
        Number(parentStory.id),
        newlyLinkedParentStoryIds,
        executor,
      );
    }
  }

  return Array.from(oldUsParentStoryIds).filter((id) => !newlyLinkedParentStoryIds.has(id));
}

async function createLinkedStoryRow(
  issueId: number,
  storyNumber: number,
  story: StoryInput,
  parentStoryId: number | null,
  linkedParentStoryIds: Set<number>,
  executor: PrismaExecutor,
) {
  if (parentStoryId != null && parentStoryId > 0) {
    linkedParentStoryIds.add(parentStoryId);
  }

  const createdStory = await executor.story.create({
    data: {
      fkIssue: BigInt(issueId),
      fkParent: parentStoryId ? BigInt(parentStoryId) : null,
      number: BigInt(storyNumber),
      title: normalizeText(story.title),
      addInfo: normalizeText(story.addinfo),
      part: normalizeText(story.part),
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });

  await linkStoryIndividuals(Number(createdStory.id), story.individuals || [], executor);
  await linkStoryAppearances(Number(createdStory.id), story.appearances || [], executor);
}

function readStoryParentLookup(story: StoryInput): ParentIssueLookup | null {
  const title = normalizeText(story.parent?.issue?.series?.title);
  const volume = Number(story.parent?.issue?.series?.volume || 0);
  const number = normalizeText(story.parent?.issue?.number);
  if (!title || volume <= 0 || !number) return null;

  return {
    title,
    volume,
    number,
  };
}

function getParentIssueCacheKey(input: { title: string; volume: number; number: string }) {
  return `${input.title}::${input.volume}::${input.number}`;
}

async function resolveParentIssuePreflight(
  parent: ParentIssueLookup,
  cache: ParentIssuePreflightCache,
  executor: PrismaExecutor = prisma,
): Promise<ParentIssueResolution> {
  const cacheKey = getParentIssueCacheKey(parent);
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const pending = (async (): Promise<ParentIssueResolution> => {
    const localIssueRefs = await findLocalParentIssueRefs(parent, executor);
    if (localIssueRefs.length > 0) {
      const verified = await verifyLocalParentIssueRefsWithWiki(parent, localIssueRefs, executor);
      if (verified.status === "matched") {
        return {
          kind: "refs",
          refs: verified.refs,
        };
      }
    }

    const crawledSeries = await crawler.crawlSeries(parent.title, parent.volume);
    const crawledIssue = (await crawler.crawlIssue(
      parent.title,
      parent.volume,
      parent.number,
    )) as CrawledIssueLike;

    const normalizedCollectedIssues = normalizeCollectedIssues(crawledIssue);
    if (normalizedCollectedIssues.length > 0) {
      const containedItems: Array<{
        lookup: ParentIssueLookup;
        storyTitle?: string;
      }> = [];
      for (const containedIssue of normalizedCollectedIssues) {
        const lookup = {
          title: containedIssue.seriesTitle,
          volume: containedIssue.seriesVolume,
          number: containedIssue.number,
        };
        await resolveParentIssuePreflight(lookup, cache, executor);
        containedItems.push({
          lookup,
          storyTitle: containedIssue.storyTitle,
        });
      }

      if (containedItems.length > 0) {
        return {
          kind: "contained",
          items: containedItems,
        };
      }
    }

    return {
      kind: "issue",
      crawledSeries: {
        publisherName: crawledSeries.publisherName,
        title: crawledSeries.title,
        volume: crawledSeries.volume,
        startyear: crawledSeries.startyear,
        endyear: crawledSeries.endyear,
        wikiPageId: crawledSeries.wikiPageId,
        wikiTitle: crawledSeries.wikiTitle,
        wikiRevId: crawledSeries.wikiRevId,
      },
      crawledIssue,
    };
  })();

  cache.set(cacheKey, pending);
  try {
    return await pending;
  } catch (error) {
    cache.delete(cacheKey);
    throw error;
  }
}

async function resolveParentStoriesForInputStory(
  story: StoryInput,
  parentIssueCache: ParentIssueCache,
  executor: PrismaExecutor,
  preflightCache?: ParentIssuePreflightCache,
) {
  const parentLookup = readStoryParentLookup(story);
  if (!parentLookup) return [];

  const cacheKey = getParentIssueCacheKey(parentLookup);
  let parentIssueRefs = parentIssueCache.get(cacheKey);
  if (parentIssueRefs == null) {
    parentIssueRefs = await findOrCrawlParentIssueRefs(parentLookup, executor, preflightCache);
    parentIssueCache.set(cacheKey, parentIssueRefs);
  }
  if (parentIssueRefs.length === 0) return [];

  const requestedParentStoryNumber = Number(story.parent?.number || 0);
  const requestedStoryTitle = normalizeStoryTitleKey(story.title);
  const matchedParentRefsByTitle =
    requestedStoryTitle === ""
      ? []
      : parentIssueRefs.filter(
          (entry) => normalizeStoryTitleKey(entry.storyTitle) === requestedStoryTitle,
        );

  const parentStories = await executor.story.findMany({
    where: {
      fkIssue: { in: parentIssueRefs.map((entry) => entry.issueId) },
      ...(requestedParentStoryNumber > 0
        ? { number: BigInt(requestedParentStoryNumber) }
        : {}),
    },
    orderBy: [{ fkIssue: "asc" }, { number: "asc" }, { id: "asc" }],
    select: { id: true, fkIssue: true, title: true, number: true },
  });

  if (parentStories.length === 0 && parentIssueRefs.length > 0) {
    const targetIssueId = parentIssueRefs[0].issueId;
    const totalStoriesOnIssue = await executor.story.count({
      where: { fkIssue: targetIssueId },
    });
    if (totalStoriesOnIssue === 0) {
      const createdFallback = await executor.story.create({
        data: {
          fkIssue: targetIssueId,
          number: BigInt(requestedParentStoryNumber > 0 ? requestedParentStoryNumber : 1),
          title: "",
          addInfo: "",
          part: "",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        select: { id: true, fkIssue: true, title: true, number: true },
      });
      return [createdFallback];
    }
  }

  if (requestedParentStoryNumber > 0) {
    return parentStories.filter(
      (entry) =>
        Number(entry.number || 0) === requestedParentStoryNumber &&
        matchesResolvedParentStory(entry, matchedParentRefsByTitle),
    );
  }

  if (matchedParentRefsByTitle.length > 0) {
    return parentStories.filter((entry) => matchesResolvedParentStory(entry, matchedParentRefsByTitle));
  }

  return parentStories;
}

function matchesResolvedParentStory(
  parentStory: { fkIssue: bigint | null; title: string },
  matchedParentRefsByTitle: ParentIssueRef[],
) {
  if (matchedParentRefsByTitle.length === 0) return true;

  return matchedParentRefsByTitle.some(
    (entry) =>
      entry.issueId === parentStory.fkIssue &&
      normalizeStoryTitleKey(entry.storyTitle) === normalizeStoryTitleKey(parentStory.title),
  );
}

async function filterUsParentStoryIds(storyIds: readonly number[], executor: PrismaExecutor) {
  const numericStoryIds = normalizeDbIds(storyIds);
  if (numericStoryIds.length === 0) return new Set<number>();

  const stories = await executor.story.findMany({
    where: { id: { in: numericStoryIds.map(BigInt) } },
    select: {
      id: true,
      issue: {
        select: {
          series: {
            select: {
              publisher: {
                select: {
                  original: true,
                },
              },
            },
          },
        },
      },
    },
  });

  const usStoryIds = new Set<number>();
  for (const story of stories) {
    if (!story.issue?.series?.publisher?.original) continue;
    const storyId = Number(story.id || 0);
    if (storyId > 0) usStoryIds.add(storyId);
  }

  return usStoryIds;
}

async function findOrCrawlParentIssueRefs(
  parent: ParentIssueLookup,
  executor: PrismaExecutor,
  preflightCache?: ParentIssuePreflightCache,
): Promise<ParentIssueRef[]> {
  const localIssueRefs = await findLocalParentIssueRefs(parent, executor);
  if (localIssueRefs.length > 0) {
    const verified = await verifyLocalParentIssueRefsWithWiki(parent, localIssueRefs, executor);
    if (verified.status === "matched") return verified.refs;
  }

  const resolution = preflightCache
    ? await resolveParentIssuePreflight(parent, preflightCache)
    : await resolveParentIssuePreflight(parent, new Map());

  if (resolution.kind === "refs") {
    return resolution.refs;
  }

  if (resolution.kind === "contained") {
    const containedIssueRefs = new Map<string, ParentIssueRef>();
    for (const containedItem of resolution.items) {
      const refs = await findOrCrawlParentIssueRefs(containedItem.lookup, executor, preflightCache);
      refs.forEach((ref) => {
        const key = `${String(ref.issueId)}::${normalizeStoryTitleKey(containedItem.storyTitle || ref.storyTitle)}`;
        containedIssueRefs.set(key, {
          issueId: ref.issueId,
          storyTitle: containedItem.storyTitle || ref.storyTitle,
        });
      });
    }
    return Array.from(containedIssueRefs.values());
  }

  const { crawledIssue } = resolution;

  if (typeof crawledIssue.wikiPageId === "number" && crawledIssue.wikiPageId > 0) {
    const existingByWikiId = await executor.issue.findFirst({
      where: { wikiPageId: BigInt(crawledIssue.wikiPageId) },
      select: {
        id: true,
        number: true,
        series: { select: { title: true, volume: true } },
      },
    });
    if (
      existingByWikiId &&
      existingByWikiId.number === parent.number &&
      Number(existingByWikiId.series?.volume || 0) === parent.volume &&
      normalizeWikiTitleForComparison(existingByWikiId.series?.title || "") ===
        normalizeWikiTitleForComparison(parent.title)
    ) {
      return [{ issueId: existingByWikiId.id }];
    }
  }

  const publisher = await findOrCreateUsPublisher(resolution.crawledSeries.publisherName, executor);
  const series = await findOrCreateUsSeries(parent, resolution.crawledSeries, publisher.id, executor);

  const issue = await executor.issue.findFirst({
    where: {
      number: parent.number,
      fkSeries: series.id,
    },
    select: { id: true, wikiPageId: true },
  });
  if (issue) {
    if (
      issue.wikiPageId != null &&
      typeof crawledIssue.wikiPageId === "number" &&
      crawledIssue.wikiPageId > 0 &&
      issue.wikiPageId !== BigInt(crawledIssue.wikiPageId)
    ) {
      throw new Error(
        `US-Issue Kollision fuer "${parent.title} Vol ${parent.volume} #${parent.number}": ` +
          `lokale wikiPageId=${String(issue.wikiPageId)} weicht von Fandom wikiPageId=${crawledIssue.wikiPageId} ab. ` +
          `Bitte zuerst den US-Wiki-Watchdog ausfuehren.`,
      );
    }
    return [{ issueId: issue.id }];
  }

  const normalizedCollectedIssues = normalizeCollectedIssues(crawledIssue);

  if (normalizedCollectedIssues.length > 0) {
    const containedIssueRefs = new Map<string, ParentIssueRef>();
    for (const containedIssue of normalizedCollectedIssues) {
      const refs = await findOrCrawlParentIssueRefs(
        {
          title: containedIssue.seriesTitle,
          volume: containedIssue.seriesVolume,
          number: containedIssue.number,
        },
        executor,
        preflightCache,
      );
      refs.forEach((ref) => {
        const key = `${String(ref.issueId)}::${normalizeStoryTitleKey(containedIssue.storyTitle || ref.storyTitle)}`;
        containedIssueRefs.set(key, {
          issueId: ref.issueId,
          storyTitle: containedIssue.storyTitle || ref.storyTitle,
        });
      });
    }
    if (containedIssueRefs.size > 0) return Array.from(containedIssueRefs.values());
  }

  const createdIssue = await executor.issue.create({
    data: {
      title: "",
      number: parent.number,
      legacyNumber: normalizeText(crawledIssue.legacyNumber),
      fkSeries: series.id,
      fkPublisher: publisher.id,
      wikiPageId:
        typeof crawledIssue.wikiPageId === "number" && crawledIssue.wikiPageId > 0
          ? BigInt(crawledIssue.wikiPageId)
          : null,
      wikiTitle: normalizeOptionalText(crawledIssue.wikiTitle),
      wikiRevId:
        typeof crawledIssue.wikiRevId === "number" && crawledIssue.wikiRevId > 0
          ? BigInt(crawledIssue.wikiRevId)
          : null,
      wikiCheckedAt:
        typeof crawledIssue.wikiPageId === "number" && crawledIssue.wikiPageId > 0
          ? new Date()
          : null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });

  const createdVariant = await executor.variant.create({
    data: {
      fkIssue: createdIssue.id,
      format: "Heft",
      variantLabel: "",
      releaseDate: coerceReleaseDateForDb(crawledIssue.releasedate),
      pages: BigInt(0),
      price: normalizeFloat(crawledIssue.price),
      currency: normalizeOptionalText(crawledIssue.currency) ?? "USD",
      comicGuideId: BigInt(0),
      isbn: "",
      limitation: null,
      addInfo: "",
      verified: false,
      collected: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });

  const mainCover = crawledIssue.cover || {
    number: 0,
    url: "",
    individuals: [],
  };

  const createdMainCover = await executor.cover.create({
    data: {
      fkVariant: createdVariant.id,
      fkParent: null,
      number: BigInt(Number(mainCover.number || 0)),
      url: normalizeOptionalText(mainCover.url) ?? "",
      addInfo: "",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });

  await linkCoverIndividuals(createdMainCover.id, mainCover.individuals || [], executor);
  await linkIssueIndividuals(createdIssue.id, crawledIssue.individuals || [], executor);
  await linkIssueArcs(createdIssue.id, crawledIssue.arcs || [], executor);

  for (const crawledStory of crawledIssue.stories || []) {
    const createdStory = await executor.story.create({
      data: {
        fkIssue: createdIssue.id,
        number: BigInt(Number(crawledStory.number || 0) || 1),
        title: normalizeText(crawledStory.title),
        addInfo: normalizeText(crawledStory.addinfo),
        part: normalizeText(crawledStory.part),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    await linkStoryIndividuals(Number(createdStory.id), crawledStory.individuals || [], executor);
    await linkStoryAppearances(Number(createdStory.id), crawledStory.appearances || [], executor);
  }

  for (const crawledVariant of crawledIssue.variants || []) {
    const variantNumber = normalizeText(crawledVariant.number || createdIssue.number || parent.number);
    const variantName = normalizeOptionalText(crawledVariant.variant);
    if (!variantName) continue;

    const variantFormat = normalizeText(crawledVariant.format || "Heft");

    let variantParentIssue = await executor.issue.findFirst({
      where: {
        fkSeries: series.id,
        number: variantNumber,
      },
    });

    if (!variantParentIssue) {
      variantParentIssue = await executor.issue.create({
        data: {
          title: "",
          number: variantNumber,
          legacyNumber: normalizeText(crawledVariant.legacyNumber || crawledIssue.legacyNumber),
          fkSeries: series.id,
          fkPublisher: publisher.id,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });
    }

    const existingVariant = await executor.variant.findFirst({
      where: {
        fkIssue: variantParentIssue.id,
        format: variantFormat,
        variantLabel: variantName,
      },
    });

    const dbVariant = existingVariant
      ? await executor.variant.update({
          where: {
            id: existingVariant.id,
          },
          data: {
            releaseDate: coerceReleaseDateForDb(
              crawledVariant.releasedate || crawledIssue.releasedate || "",
            ),
            price: normalizeFloat(crawledVariant.price),
            currency: normalizeOptionalText(crawledVariant.currency || crawledIssue.currency) ?? "USD",
            updatedAt: new Date(),
          },
        })
      : await executor.variant.create({
          data: {
            fkIssue: variantParentIssue.id,
            format: variantFormat,
            variantLabel: variantName,
            releaseDate: coerceReleaseDateForDb(
              crawledVariant.releasedate || crawledIssue.releasedate || "",
            ),
            pages: BigInt(0),
            price: normalizeFloat(crawledVariant.price),
            currency: normalizeOptionalText(crawledVariant.currency || crawledIssue.currency) ?? "USD",
            comicGuideId: BigInt(0),
            isbn: "",
            limitation: null,
            addInfo: "",
            verified: false,
            collected: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });

    const variantCover = crawledVariant.cover;
    if (!variantCover) continue;

    const existingCover = await executor.cover.findFirst({
      where: {
        fkVariant: dbVariant.id,
      },
    });

    const createdVariantCover = existingCover
      ? await executor.cover.update({
          where: { id: existingCover.id },
          data: {
            url: normalizeOptionalText(variantCover.url) ?? "",
            number: BigInt(Number(variantCover.number || 0)),
            updatedAt: new Date(),
          },
        })
      : await executor.cover.create({
          data: {
            fkVariant: dbVariant.id,
            fkParent: null,
            number: BigInt(Number(variantCover.number || 0)),
            url: normalizeOptionalText(variantCover.url) ?? "",
            addInfo: "",
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });

    await linkCoverIndividuals(createdVariantCover.id, variantCover.individuals || [], executor);
    await recalculatePreferredVariantForIssue(variantParentIssue.id, executor);
  }

  await recalculatePreferredVariantForIssue(createdIssue.id, executor);

  return [{ issueId: createdIssue.id }];
}

async function findLocalParentIssueRefs(
  parent: { title: string; volume: number; number: string },
  executor: PrismaExecutor,
): Promise<Array<{ issueId: bigint; wikiPageId: bigint | null }>> {
  const localIssues = await executor.issue.findMany({
    where: {
      number: parent.number,
      series: {
        title: parent.title,
        volume: BigInt(parent.volume),
        publisher: {
          original: true,
        },
      },
    },
    orderBy: [{ id: "asc" }],
    select: { id: true, wikiPageId: true },
  });

  return localIssues.map((entry) => ({ issueId: entry.id, wikiPageId: entry.wikiPageId }));
}

async function verifyLocalParentIssueRefsWithWiki(
  parent: { title: string; volume: number; number: string },
  localIssues: Array<{ issueId: bigint; wikiPageId: bigint | null }>,
  executor: PrismaExecutor,
): Promise<{ status: "matched"; refs: ParentIssueRef[] } | { status: "collision" }> {
  const toRefs = (items: Array<{ issueId: bigint }>): ParentIssueRef[] =>
    items.map((entry) => ({ issueId: entry.issueId }));

  const wikiInfo = await crawler.resolveIssuePageInfo(parent.title, parent.volume, parent.number);
  if (!wikiInfo || typeof wikiInfo.pageId !== "number" || wikiInfo.pageId <= 0) {
    return { status: "matched", refs: toRefs(localIssues) };
  }

  const resolvedPageId = BigInt(wikiInfo.pageId);
  const now = new Date();

  const exactMatch = localIssues.find((entry) => entry.wikiPageId === resolvedPageId);
  if (exactMatch) {
    await executor.issue.update({
      where: { id: exactMatch.issueId },
      data: {
        wikiTitle: wikiInfo.title ?? undefined,
        wikiRevId: typeof wikiInfo.revId === "number" ? BigInt(wikiInfo.revId) : undefined,
        wikiCheckedAt: now,
      },
    });
    return { status: "matched", refs: toRefs(localIssues) };
  }

  const legacyUnlinked = localIssues.find((entry) => entry.wikiPageId == null);
  if (legacyUnlinked) {
    await executor.issue.update({
      where: { id: legacyUnlinked.issueId },
      data: {
        wikiPageId: resolvedPageId,
        wikiTitle: wikiInfo.title ?? null,
        wikiRevId: typeof wikiInfo.revId === "number" ? BigInt(wikiInfo.revId) : null,
        wikiCheckedAt: now,
      },
    });
    return { status: "matched", refs: toRefs(localIssues) };
  }

  const existingByWikiId = await executor.issue.findFirst({
    where: { wikiPageId: resolvedPageId },
    select: { id: true },
  });
  if (existingByWikiId) {
    return { status: "matched", refs: [{ issueId: existingByWikiId.id }] };
  }

  const collisionPayload = JSON.stringify({
    source: "us-wiki-write-guard",
    kind: "wiki_page_id_collision",
    requestedParent: parent,
    localWikiPageId: localIssues[0].wikiPageId ? String(localIssues[0].wikiPageId) : null,
    fandomWikiPageId: String(resolvedPageId),
    fandomWikiTitle: wikiInfo.title ?? null,
  });

  await executor.$executeRaw(Prisma.sql`
    INSERT INTO shortbox.changerequests (fk_issue, createdat, type, changerequest)
    VALUES (${localIssues[0].issueId}, ${now}, ${"ISSUE"}, ${collisionPayload}::jsonb)
  `);

  return { status: "collision" };
}

async function findOrCreateUsPublisher(
  publisherName: string | undefined,
  executor: PrismaExecutor,
) {
  const normalizedPublisherName = normalizeText(publisherName) || "Marvel Comics";
  const existingPublisher = await executor.publisher.findFirst({
    where: {
      name: normalizedPublisherName,
      original: true,
    },
  });
  if (existingPublisher) return existingPublisher;

  return executor.publisher.create({
    data: {
      name: normalizedPublisherName,
      original: true,
      addInfo: "",
      startYear: BigInt(0),
      endYear: BigInt(0),
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });
}

async function findOrCreateUsSeries(
  parent: { title: string; volume: number },
  crawledSeries: {
    title: string;
    volume: number;
    startyear?: number;
    endyear?: number;
    wikiPageId?: number;
    wikiTitle?: string;
    wikiRevId?: number;
  },
  publisherId: bigint,
  executor: PrismaExecutor,
) {
  if (typeof crawledSeries.wikiPageId === "number" && crawledSeries.wikiPageId > 0) {
    const existingByWikiId = await executor.series.findFirst({
      where: {
        wikiPageId: BigInt(crawledSeries.wikiPageId),
        fkPublisher: publisherId,
      },
    });
    if (existingByWikiId) return existingByWikiId;
  }

  const existingSeries = await executor.series.findFirst({
    where: {
      title: parent.title,
      volume: BigInt(parent.volume),
      fkPublisher: publisherId,
    },
  });
  if (existingSeries) {
    if (
      existingSeries.wikiPageId == null &&
      typeof crawledSeries.wikiPageId === "number" &&
      crawledSeries.wikiPageId > 0
    ) {
      return executor.series.update({
        where: { id: existingSeries.id },
        data: {
          wikiPageId: BigInt(crawledSeries.wikiPageId),
          wikiTitle: normalizeOptionalText(crawledSeries.wikiTitle),
          wikiRevId:
            typeof crawledSeries.wikiRevId === "number" && crawledSeries.wikiRevId > 0
              ? BigInt(crawledSeries.wikiRevId)
              : null,
          wikiCheckedAt: new Date(),
        },
      });
    }
    return existingSeries;
  }

  return executor.series.create({
    data: {
      title: crawledSeries.title,
      volume: BigInt(crawledSeries.volume),
      startYear: BigInt(crawledSeries.startyear || 0),
      endYear: BigInt(crawledSeries.endyear || 0),
      addInfo: "",
      fkPublisher: publisherId,
      wikiPageId:
        typeof crawledSeries.wikiPageId === "number" && crawledSeries.wikiPageId > 0
          ? BigInt(crawledSeries.wikiPageId)
          : null,
      wikiTitle: normalizeOptionalText(crawledSeries.wikiTitle),
      wikiRevId:
        typeof crawledSeries.wikiRevId === "number" && crawledSeries.wikiRevId > 0
          ? BigInt(crawledSeries.wikiRevId)
          : null,
      wikiCheckedAt:
        typeof crawledSeries.wikiPageId === "number" && crawledSeries.wikiPageId > 0
          ? new Date()
          : null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  });
}

function normalizeCollectedIssues(crawledIssue: CrawledIssueLike) {
  let collectedEntries: NonNullable<CrawledIssueLike["collectedIssues"]> = [];
  if (Array.isArray(crawledIssue.collectedIssues)) {
    collectedEntries = crawledIssue.collectedIssues;
  } else if (Array.isArray(crawledIssue.containedIssues)) {
    collectedEntries = crawledIssue.containedIssues;
  }

  return collectedEntries
    .map((entry) => ({
      number: normalizeText(entry?.number),
      storyTitle: normalizeText(entry?.storyTitle),
      seriesTitle: normalizeText(entry?.series?.title),
      seriesVolume: Number(entry?.series?.volume || 0),
    }))
    .filter((entry) => entry.number && entry.seriesTitle && entry.seriesVolume > 0);
}
