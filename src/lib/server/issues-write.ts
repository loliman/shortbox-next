import type { PrismaClient, Prisma } from "@prisma/client";
import "server-only";

import { prisma } from "../prisma/client";
import {
  handleIssueWriteEffects,
  recalculateCollectionFlagsForIssues,
  recalculateStoryCollectionFlagsForFamilies,
} from "./issue-materialize-write";
import { updateStoryFilterFlagsForIssue } from "./story-filter-write";
import {
  coerceReleaseDateForDb,
  normalizeBigInt,
  normalizeFloat,
  normalizeOptionalText,
  normalizeText,
} from "./issues-write-shared";
import {
  prepareParentIssuePreflight,
  syncStoriesFromParentRefs,
  type CrawledArcLike,
  type CrawledNamedType,
  type ParentIssueCache,
  type ParentIssuePreflightCache,
  type StoryInput,
} from "./issues-write-stories";
import { Result, success, failure } from "@/src/types/result";
import { buildVariantBatchLabels, type IssueCopyBatchInput } from "@/src/util/issue-copy";

type PrismaExecutor = Prisma.TransactionClient | PrismaClient;

type PublisherRef = {
  name?: string | null;
  us?: boolean | null;
};

const ISSUE_TRANSACTION_OPTIONS = {
  maxWait: 10_000,
  timeout: 120_000,
} as const;

type BundleItemInput = {
  position?: number | string | null;
  rawTitle?: string | null;
  addInfo?: string | null;
  addinfo?: string | null;
  containedIssue?: {
    number?: string | null;
    series?: {
      title?: string | null;
      volume?: number | string | null;
      publisher?: PublisherRef | null;
    } | null;
  } | null;
};

type IssueInput = {
  id?: string | number | null;
  variantId?: string | number | null;
  title?: string | null;
  number?: string | null;
  format?: string | null;
  variant?: string | null;
  releasedate?: string | null;
  pages?: number | null;
  price?: number | null;
  currency?: string | null;
  comicguideid?: string | number | null;
  gcdid?: string | number | null;
  legacy_number?: string | null;
  isbn?: string | null;
  limitation?: string | null;
  addinfo?: string | null;
  verified?: boolean;
  collected?: boolean;
  cover?:
    | string
    | {
        url?: string | null;
        number?: number | null;
        addinfo?: string | null;
        individuals?: CrawledNamedType[];
      }
    | null;
  individuals?: CrawledNamedType[];
  arcs?: CrawledArcLike[];
  stories?: StoryInput[];
  bundleItems?: BundleItemInput[];
  series?: {
    title?: string | null;
    volume?: number | null;
    publisher?: PublisherRef | null;
  } | null;
};

type IssueSeriesMeta = {
  title: string;
  volume: number;
  startyear: number;
  endyear: number;
  publisher?: {
    name: string;
    us: boolean;
  };
};

type IssueWriteMeta = {
  createdSeries?: IssueSeriesMeta;
};

type IssueWriteItemResult = {
  item: ReturnType<typeof toIssuePayload>;
  meta?: IssueWriteMeta;
};

type IssueWriteBatchResult = {
  items: Array<ReturnType<typeof toIssuePayload>>;
  meta?: IssueWriteMeta;
};

export async function createIssue(item: IssueInput): Promise<Result<IssueWriteItemResult>> {
  try {
    const preflightCache = await prepareParentIssuePreflight(item);
    const res = await prisma.$transaction(async (tx) => {
      const result = await createIssueRecord(item, tx, undefined, preflightCache);
      await handleIssueWriteEffects(BigInt(result.item.id), tx);
      return result;
    }, ISSUE_TRANSACTION_OPTIONS);
    return success(res);
  } catch (error) {
    return failure(error as Error);
  }
}

export async function createIssueBatch(
  item: IssueInput,
  batch: IssueCopyBatchInput,
): Promise<Result<IssueWriteBatchResult>> {
  try {
    const preflightCache = await prepareParentIssuePreflight(item);
    const res = await prisma.$transaction(async (tx) => {
      const variants = buildVariantBatchLabels(batch);
      const createdItems: Array<ReturnType<typeof toIssuePayload>> = [];
      let meta: IssueWriteMeta | undefined;

      for (const variant of variants) {
        const createdResult = await createIssueRecord(
          {
            ...item,
            variant,
          },
          tx,
          undefined,
          preflightCache,
        );
        createdItems.push(createdResult.item);
        if (!meta?.createdSeries && createdResult.meta?.createdSeries) {
          meta = createdResult.meta;
        }
      }

      const createdIssueIds = Array.from(new Set(createdItems.map((i) => BigInt(i.id))));
      for (const id of createdIssueIds) {
        await handleIssueWriteEffects(id, tx);
      }

      return {
        items: createdItems,
        ...(meta ? { meta } : {}),
      };
    }, ISSUE_TRANSACTION_OPTIONS);
    return success(res);
  } catch (error) {
    return failure(error as Error);
  }
}

export async function editIssue(item: IssueInput): Promise<Result<IssueWriteItemResult>> {
  try {
    const preflightCache = await prepareParentIssuePreflight(item);
    const res = await prisma.$transaction(async (tx) => {
      const resolvedExisting = await resolveExistingIssueForEdit(item, tx);
      if (resolvedExisting == null) throw new Error("Issue not found");

      const newPublisher = await findPublisher(item.series?.publisher, tx);
      if (newPublisher == null) throw new Error("Publisher not found");

      const { series: newSeries, created: createdSeries } = await findOrCreateIssueSeries(
        item.series,
        newPublisher.id,
        tx,
      );

      let existingVariant = null;
      const variantId = normalizeBigInt(item.variantId);
      if (variantId != null) {
        existingVariant = await tx.variant.findUnique({
          where: { id: variantId },
        });
      }

      if (!existingVariant) {
        existingVariant = await tx.variant.findFirst({
          where: {
            fkIssue: resolvedExisting.id,
            format: normalizeText(item.format),
            ...(normalizeOptionalText(item.variant) === null
              ? {
                  OR: [
                    { variantLabel: null },
                    { variantLabel: "" },
                  ],
                }
              : {
                  variantLabel: normalizeOptionalText(item.variant),
                }),
          },
        });
      }

      if (!existingVariant) {
        const variants = await tx.variant.findMany({
          where: { fkIssue: resolvedExisting.id },
        });
        if (variants.length === 1) {
          existingVariant = variants[0];
        }
      }

      if (!existingVariant) throw new Error("Variant not found");

      const targetIssue = await tx.issue.findFirst({
        where: {
          fkSeries: newSeries.id,
          number: normalizeText(item.number),
        },
      });

      let updatedIssue;
      let updatedVariant;

      if (targetIssue && targetIssue.id !== resolvedExisting.id) {
        // CONFLICT PATH: Re-parent the variant to targetIssue
        const duplicateVariantInTarget = await tx.variant.findFirst({
          where: {
            fkIssue: targetIssue.id,
            format: normalizeText(item.format),
            ...(normalizeOptionalText(item.variant) === null
              ? {
                  OR: [
                    { variantLabel: null },
                    { variantLabel: "" },
                  ],
                }
              : {
                  variantLabel: normalizeOptionalText(item.variant),
                }),
          },
        });
        if (duplicateVariantInTarget) {
          throw new Error("Variant already exists in target issue");
        }

        updatedVariant = await tx.variant.update({
          where: {
            id: existingVariant.id,
          },
          data: {
            fkIssue: targetIssue.id,
            format: normalizeText(item.format),
            variantLabel: normalizeOptionalText(item.variant),
            releaseDate: coerceReleaseDateForDb(item.releasedate),
            pages: normalizeBigInt(item.pages) ?? BigInt(0),
            price: normalizeFloat(item.price),
            currency: normalizeOptionalText(item.currency) ?? "",
            isbn: normalizeOptionalText(item.isbn) ?? "",
            limitation: normalizeBigInt(item.limitation),
            addInfo: normalizeOptionalText(item.addinfo) ?? "",
            updatedAt: new Date(),
            ...(typeof item.verified === "boolean" ? { verified: item.verified } : {}),
            ...(typeof item.collected === "boolean" ? { collected: item.collected } : {}),
            ...(item.comicguideid === undefined
              ? {}
              : { comicGuideId: normalizeBigInt(item.comicguideid) }),
            ...(item.gcdid === undefined
              ? {}
              : { gcdId: normalizeBigInt(item.gcdid) }),
          },
        });

        updatedIssue = await tx.issue.update({
          where: {
            id: targetIssue.id,
          },
          data: {
            title: normalizeText(item.title),
            legacyNumber: normalizeText(item.legacy_number),
            fkPublisher: newPublisher.id,
            updatedAt: new Date(),
          },
          include: {
            series: {
              include: {
                publisher: true,
              },
            },
          },
        });

        const originalVariantsCount = await tx.variant.count({
          where: {
            fkIssue: resolvedExisting.id,
          },
        });

        if (originalVariantsCount === 0) {
          await deleteEmptyParentIssueWithStoryCascade(
            resolvedExisting.id,
            resolvedExisting.fkSeries,
            resolvedExisting.number,
            tx,
          );
        } else {
          await handleIssueWriteEffects(resolvedExisting.id, tx);
        }
      } else {
        // NON-CONFLICT PATH: Standard update
        await assertIssueSeriesIdentityIsAvailable(
          {
            fkSeries: newSeries.id,
            number: item.number,
            format: item.format,
            variant: item.variant,
            excludeId: resolvedExisting.id,
          },
          tx,
        );

        const duplicateVariantInSameIssue = await tx.variant.findFirst({
          where: {
            fkIssue: resolvedExisting.id,
            format: normalizeText(item.format),
            ...(normalizeOptionalText(item.variant) === null
              ? {
                  OR: [
                    { variantLabel: null },
                    { variantLabel: "" },
                  ],
                }
              : {
                  variantLabel: normalizeOptionalText(item.variant),
                }),
            NOT: {
              id: existingVariant.id,
            },
          },
        });
        if (duplicateVariantInSameIssue) {
          throw new Error("Variant already exists in this issue");
        }

        updatedIssue = await tx.issue.update({
          where: {
            id: resolvedExisting.id,
          },
          data: {
            title: normalizeText(item.title),
            number: normalizeText(item.number),
            legacyNumber: normalizeText(item.legacy_number),
            fkSeries: newSeries.id,
            fkPublisher: newPublisher.id,
            updatedAt: new Date(),
          },
          include: {
            series: {
              include: {
                publisher: true,
              },
            },
          },
        });

        updatedVariant = await tx.variant.update({
          where: {
            id: existingVariant.id,
          },
          data: {
            format: normalizeText(item.format),
            variantLabel: normalizeOptionalText(item.variant),
            releaseDate: coerceReleaseDateForDb(item.releasedate),
            pages: normalizeBigInt(item.pages) ?? BigInt(0),
            price: normalizeFloat(item.price),
            currency: normalizeOptionalText(item.currency) ?? "",
            isbn: normalizeOptionalText(item.isbn) ?? "",
            limitation: normalizeBigInt(item.limitation),
            addInfo: normalizeOptionalText(item.addinfo) ?? "",
            updatedAt: new Date(),
            ...(typeof item.verified === "boolean" ? { verified: item.verified } : {}),
            ...(typeof item.collected === "boolean" ? { collected: item.collected } : {}),
            ...(item.comicguideid === undefined
              ? {}
              : { comicGuideId: normalizeBigInt(item.comicguideid) }),
            ...(item.gcdid === undefined
              ? {}
              : { gcdId: normalizeBigInt(item.gcdid) }),
          },
        });
      }

      const isConflictReparent = targetIssue && targetIssue.id !== resolvedExisting.id;
      if (!isConflictReparent && shouldSyncIssueStories(item, newPublisher.original)) {
        await syncStoriesFromParentRefs(
          Number(updatedIssue.id),
          item,
          tx,
          undefined,
          preflightCache,
        );
      }

      if (!newPublisher.original && Object.hasOwn(item, "bundleItems")) {
        await syncBundleItems(
          Number(updatedIssue.id),
          Number(updatedVariant.id),
          item,
          tx,
        );
      }

      await handleIssueWriteEffects(updatedIssue.id, tx);

      return {
        item: toIssuePayload(updatedIssue, updatedVariant),
        ...(createdSeries ? { meta: { createdSeries: toIssueSeriesMeta(newSeries) } } : {}),
      };
    }, ISSUE_TRANSACTION_OPTIONS);
    return success(res);
  } catch (error) {
    return failure(error as Error);
  }
}

async function deleteEmptyParentIssueWithStoryCascade(
  issueId: bigint,
  fkSeries: bigint | null,
  number: string,
  tx: PrismaExecutor,
) {
  const storiesForDeletion = await tx.story.findMany({
    where: { fkIssue: issueId },
    select: { id: true, fkParent: true },
  });
  const parentIdsForDeletion = storiesForDeletion
    .map((s) => s.fkParent)
    .filter((id): id is bigint => id != null);
  const ownStoryIdsForDeletion = storiesForDeletion.map((s) => s.id);

  const affectedIssuesForDeletion = await tx.issue.findMany({
    where: {
      series: { publisher: { original: false } },
      id: { not: issueId },
      OR: [
        ...(fkSeries !== null ? [{ fkSeries, number }] : []),
        ...(parentIdsForDeletion.length > 0 || ownStoryIdsForDeletion.length > 0
          ? [
              {
                stories: {
                  some: {
                    fkParent: { in: [...parentIdsForDeletion, ...ownStoryIdsForDeletion] },
                  },
                },
              },
            ]
          : []),
      ],
    },
    select: { id: true },
  });
  const affectedIssueIdsForDeletion = Array.from(new Set(affectedIssuesForDeletion.map((i) => i.id)));

  if (ownStoryIdsForDeletion.length > 0) {
    await tx.story.updateMany({
      where: { fkParent: { in: ownStoryIdsForDeletion } },
      data: { fkParent: null },
    });

    await tx.story.updateMany({
      where: { fkReprint: { in: ownStoryIdsForDeletion } },
      data: { fkReprint: null },
    });

    await tx.storyAppearance.deleteMany({
      where: { fkStory: { in: ownStoryIdsForDeletion } },
    });

    await tx.storyIndividual.deleteMany({
      where: { fkStory: { in: ownStoryIdsForDeletion } },
    });

    await tx.story.deleteMany({
      where: { id: { in: ownStoryIdsForDeletion } },
    });
  }

  await tx.issueArc.deleteMany({
    where: { fkIssue: issueId },
  });

  await tx.issueIndividual.deleteMany({
    where: { fkIssue: issueId },
  });

  await tx.changeRequest.deleteMany({
    where: { fkIssue: Number(issueId) },
  });

  await tx.issue.delete({
    where: { id: issueId },
  });

  if (parentIdsForDeletion.length > 0 || ownStoryIdsForDeletion.length > 0) {
    await recalculateStoryCollectionFlagsForFamilies(
      [...parentIdsForDeletion, ...ownStoryIdsForDeletion],
      tx,
    );
  }

  if (affectedIssueIdsForDeletion.length > 0) {
    for (const affectedId of affectedIssueIdsForDeletion) {
      await updateStoryFilterFlagsForIssue(Number(affectedId), tx);
    }
    await recalculateCollectionFlagsForIssues(affectedIssueIdsForDeletion, tx);
  }
}

async function resolveExistingIssueForEdit(item: IssueInput, executor: PrismaExecutor) {
  const issueId = normalizeBigInt(item.id);
  if (issueId != null) {
    const existingIssue = await executor.issue.findUnique({
      where: {
        id: issueId,
      },
    });
    if (existingIssue) return existingIssue;
  }

  const publisher = await findPublisher(item.series?.publisher, executor);
  if (publisher == null) throw new Error("Publisher not found");

  const series = await executor.series.findFirst({
    where: {
      title: normalizeText(item.series?.title),
      volume: BigInt(Number(item.series?.volume ?? 0)),
      fkPublisher: publisher.id,
    },
  });
  if (series == null) throw new Error("Series not found");

  const resolvedExistingMatch = await findIssueBySeriesIdentity(
    {
      fkSeries: series.id,
      number: item.number,
      format: item.format,
      variant: item.variant,
    },
    executor,
  );
  if (resolvedExistingMatch?.id == null) return null;

  return executor.issue.findUnique({
    where: {
      id: resolvedExistingMatch.id,
    },
  });
}

async function assertIssueSeriesIdentityIsAvailable(
  input: {
    fkSeries: bigint;
    number?: string | null;
    format?: string | null;
    variant?: string | null;
    excludeId?: bigint;
  },
  executor: PrismaExecutor,
) {
  const duplicateIssue = await findIssueBySeriesIdentity(input, executor);
  if (duplicateIssue) {
    throw new Error("Issue already exists");
  }
}

function shouldSyncIssueStories(item: IssueInput, isUsPublisher: boolean) {
  return !isUsPublisher && Object.hasOwn(item, "stories");
}

export async function deleteIssueByLookup(item: IssueInput, executor: PrismaExecutor = prisma): Promise<Result<boolean>> {
  try {
    const runDelete = async (tx: PrismaExecutor) => {
      const publisher = await tx.publisher.findFirst({
        where: {
          name: normalizeText(item.series?.publisher?.name),
          ...(typeof item.series?.publisher?.us === "boolean"
            ? { original: item.series.publisher.us }
            : {}),
        },
      });
      if (!publisher) throw new Error("Publisher not found");

      const series = await tx.series.findFirst({
        where: {
          title: normalizeText(item.series?.title),
          volume: BigInt(Number(item.series?.volume ?? 0)),
          fkPublisher: publisher.id,
        },
      });
      if (!series) throw new Error("Series not found");

      const parentIssue = await tx.issue.findFirst({
        where: {
          fkSeries: series.id,
          number: normalizeText(item.number),
        },
      });
      if (!parentIssue) throw new Error("Issue not found");

      const variant = await tx.variant.findFirst({
        where: {
          fkIssue: parentIssue.id,
          format: normalizeText(item.format),
          ...(normalizeOptionalText(item.variant) === null
            ? {
                OR: [
                  { variantLabel: null },
                  { variantLabel: "" },
                ],
              }
            : {
                variantLabel: normalizeOptionalText(item.variant),
              }),
        },
      });
      if (!variant) throw new Error("Variant not found");

      const coverRows = await tx.cover.findMany({
        where: {
          fkVariant: variant.id,
        },
        select: {
          id: true,
        },
      });
      const coverIds = coverRows.map((entry) => entry.id);

      if (coverIds.length > 0) {
        await tx.cover.updateMany({
          where: {
            fkParent: {
              in: coverIds,
            },
          },
          data: {
            fkParent: null,
          },
        });

        await tx.coverIndividual.deleteMany({
          where: {
            fkCover: {
              in: coverIds,
            },
          },
        });

        await tx.cover.deleteMany({
          where: {
            id: {
              in: coverIds,
            },
          },
        });
      }

      await tx.variant.delete({
        where: {
          id: variant.id,
        },
      });

      const otherVariantsCount = await tx.variant.count({
        where: {
          fkIssue: parentIssue.id,
        },
      });

      if (otherVariantsCount === 0) {
        await deleteEmptyParentIssueWithStoryCascade(
          parentIssue.id,
          parentIssue.fkSeries,
          parentIssue.number,
          tx,
        );
      } else {
        await handleIssueWriteEffects(parentIssue.id, tx);
      }
    };

    if (executor === prisma) {
      await prisma.$transaction(async (tx) => {
        await runDelete(tx);
      });
    } else {
      await runDelete(executor);
    }

    return success(true);
  } catch (error) {
    return failure(error as Error);
  }
}

async function createIssueRecord(
  item: IssueInput,
  tx: PrismaExecutor,
  parentIssueCache: ParentIssueCache = new Map(),
  preflightCache?: ParentIssuePreflightCache,
) {
  const publisher = await findPublisher(item.series?.publisher, tx);
  if (!publisher) throw new Error("Publisher not found");

  const { series, created: createdSeries } = await findOrCreateIssueSeries(item.series, publisher.id, tx);

  let parentIssue = await tx.issue.findFirst({
    where: {
      fkSeries: series.id,
      number: normalizeText(item.number),
    },
  });

  const now = new Date();
  const isNewParent = !parentIssue;
  if (!parentIssue) {
    parentIssue = await tx.issue.create({
      data: {
        title: normalizeText(item.title),
        number: normalizeText(item.number),
        legacyNumber: normalizeText(item.legacy_number),
        fkSeries: series.id,
        fkPublisher: publisher.id,
        createdAt: now,
        updatedAt: now,
      },
    });
  }

  const duplicateVariant = await tx.variant.findFirst({
    where: {
      fkIssue: parentIssue.id,
      format: normalizeText(item.format),
      ...(normalizeOptionalText(item.variant) === null
        ? {
            OR: [
              { variantLabel: null },
              { variantLabel: "" },
            ],
          }
        : {
            variantLabel: normalizeOptionalText(item.variant),
          }),
    },
  });
  if (duplicateVariant) {
    throw new Error("Issue already exists");
  }

  const createdVariant = await tx.variant.create({
    data: {
      fkIssue: parentIssue.id,
      format: normalizeText(item.format),
      variantLabel: normalizeOptionalText(item.variant),
      releaseDate: coerceReleaseDateForDb(item.releasedate),
      pages: normalizeBigInt(item.pages) ?? BigInt(0),
      price: normalizeFloat(item.price),
      currency: normalizeOptionalText(item.currency) ?? "",
      comicGuideId: normalizeBigInt(item.comicguideid),
      gcdId: normalizeBigInt(item.gcdid),
      isbn: normalizeOptionalText(item.isbn) ?? "",
      limitation: normalizeBigInt(item.limitation),
      addInfo: normalizeOptionalText(item.addinfo) ?? "",
      verified: Boolean(item.verified),
      collected: typeof item.collected === "boolean" ? item.collected : null,
      createdAt: now,
      updatedAt: now,
    },
  });

  const fullParentIssue = await tx.issue.findUnique({
    where: { id: parentIssue.id },
    include: {
      series: {
        include: {
          publisher: true,
        },
      },
    },
  });
  if (!fullParentIssue) throw new Error("Issue not found after creation");

  if (isNewParent && shouldSyncIssueStories(item, publisher.original)) {
    await syncStoriesFromParentRefs(Number(fullParentIssue.id), item, tx, parentIssueCache, preflightCache);
  }

  if (!publisher.original && Object.hasOwn(item, "bundleItems")) {
    await syncBundleItems(
      Number(fullParentIssue.id),
      Number(createdVariant.id),
      item,
      tx,
    );
  }

  return {
    item: toIssuePayload(fullParentIssue, createdVariant),
    ...(createdSeries ? { meta: { createdSeries: toIssueSeriesMeta(series) } } : {}),
  };
}

async function findPublisher(publisher: PublisherRef | null | undefined, executor: PrismaExecutor) {
  return executor.publisher.findFirst({
    where: {
      name: normalizeText(publisher?.name),
      ...(typeof publisher?.us === "boolean" ? { original: publisher.us } : {}),
    },
  });
}

async function findOrCreateIssueSeries(
  seriesInput: IssueInput["series"],
  publisherId: bigint,
  executor: PrismaExecutor,
) {
  const title = normalizeText(seriesInput?.title);
  const volume = BigInt(Number(seriesInput?.volume ?? 0));

  let series = await executor.series.findFirst({
    where: {
      title,
      volume,
      fkPublisher: publisherId,
    },
    include: {
      publisher: true,
    },
  });

  if (series) {
    return {
      series,
      created: false,
    };
  }

  const currentYear = new Date().getFullYear();
  series = await executor.series.create({
    data: {
      title,
      volume,
      startYear: BigInt(currentYear),
      endYear: BigInt(0),
      genre: "",
      addInfo: "",
      fkPublisher: publisherId,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    include: {
      publisher: true,
    },
  });

  return {
    series,
    created: true,
  };
}

function toIssueSeriesMeta(series: {
  title: string | null;
  volume: bigint;
  startYear: bigint;
  endYear: bigint | null;
  publisher: {
    name: string;
    original: boolean;
  } | null;
}): IssueSeriesMeta {
  return {
    title: series.title || "",
    volume: Number(series.volume),
    startyear: Number(series.startYear),
    endyear: series.endYear === null ? 0 : Number(series.endYear),
    publisher: series.publisher
      ? {
           name: series.publisher.name,
           us: series.publisher.original,
         }
      : undefined,
  };
}

function toIssuePayload(
  issue: {
    id: bigint;
    title: string;
    number: string;
    series: {
      id: bigint;
      title: string | null;
      volume: bigint;
      publisher: {
        id: bigint;
        name: string;
        original: boolean;
      } | null;
    } | null;
  },
  variant?: {
    id: bigint;
    format: string;
    variantLabel: string | null;
    releaseDate: Date | null;
    pages: bigint | null;
    price: Prisma.Decimal | number | null;
    currency: string | null;
    comicGuideId: bigint | null;
    isbn: string | null;
    limitation: bigint | null;
    addInfo: string | null;
    verified: boolean;
    collected: boolean | null;
  } | null,
) {
  return {
    id: String(issue.id),
    variantId: variant ? String(variant.id) : undefined,
    title: issue.title || "",
    number: issue.number || "",
    format: variant?.format || "",
    variant: variant?.variantLabel || "",
    releasedate: variant?.releaseDate ? variant.releaseDate.toISOString().slice(0, 10) : "",
    pages: variant?.pages === null || variant?.pages === undefined ? 0 : Number(variant.pages),
    price: variant?.price ? Number(variant.price) : 0,
    currency: variant?.currency || "",
    comicguideid: variant?.comicGuideId === null || variant?.comicGuideId === undefined ? 0 : Number(variant.comicGuideId),
    isbn: variant?.isbn || "",
    limitation: variant?.limitation === null || variant?.limitation === undefined ? "" : String(variant.limitation),
    addinfo: variant?.addInfo || "",
    verified: variant?.verified ?? false,
    collected: variant?.collected ?? false,
    series: issue.series
      ? {
          id: String(issue.series.id),
          title: issue.series.title || "",
          volume: Number(issue.series.volume),
          publisher: issue.series.publisher
            ? {
                id: String(issue.series.publisher.id),
                name: issue.series.publisher.name,
                us: issue.series.publisher.original,
              }
            : undefined,
        }
      : undefined,
  };
}

async function findIssueBySeriesIdentity(
  input: {
    fkSeries: bigint;
    number?: string | null;
    format?: string | null;
    variant?: string | null;
    excludeId?: bigint;
  },
  executor: PrismaExecutor,
) {
  const normalizedNumber = normalizeText(input.number);
  const normalizedFormat = normalizeText(input.format);
  const normalizedVariant = normalizeOptionalText(input.variant);

  const matchedVariant = await executor.variant.findFirst({
    where: {
      issue: {
        fkSeries: input.fkSeries,
        number: normalizedNumber,
        ...(input.excludeId ? { NOT: { id: input.excludeId } } : {}),
      },
      format: normalizedFormat,
      variantLabel: normalizedVariant || null,
    },
    select: {
      fkIssue: true,
    },
  });

  return matchedVariant ? { id: matchedVariant.fkIssue } : null;
}

async function syncBundleItems(
  bundleIssueId: number,
  bundleVariantId: number,
  item: IssueInput,
  executor: PrismaExecutor,
) {
  const inputBundleItems = Array.isArray(item.bundleItems) ? item.bundleItems : [];
  const normalizedVariantLabel = normalizeOptionalText(item.variant) ?? "";

  await executor.issueBundleItem.deleteMany({
    where: {
      fkBundleIssue: BigInt(bundleIssueId),
      OR: [
        { fkBundleVariant: BigInt(bundleVariantId) },
        {
          fkBundleVariant: null,
          versionLabel: normalizedVariantLabel,
        },
      ],
    },
  });

  if (inputBundleItems.length === 0) {
    return;
  }

  for (const bundleItem of inputBundleItems) {
    let containedIssueId: bigint | null = null;

    if (bundleItem.containedIssue) {
      const containedPub = await findPublisher(bundleItem.containedIssue.series?.publisher, executor);
      if (containedPub) {
        const containedSeries = await executor.series.findFirst({
          where: {
            title: normalizeText(bundleItem.containedIssue.series?.title),
            volume: BigInt(Number(bundleItem.containedIssue.series?.volume ?? 0)),
            fkPublisher: containedPub.id,
          },
        });

        if (containedSeries) {
          const resolvedContainedIssue = await executor.issue.findFirst({
            where: {
              fkSeries: containedSeries.id,
              number: normalizeText(bundleItem.containedIssue.number),
            },
          });
          if (resolvedContainedIssue) {
            containedIssueId = resolvedContainedIssue.id;
          }
        }
      }
    }

    await executor.issueBundleItem.create({
      data: {
        fkBundleIssue: BigInt(bundleIssueId),
        fkBundleVariant: BigInt(bundleVariantId),
        fkContainedIssue: containedIssueId,
        rawTitle: normalizeText(bundleItem.rawTitle),
        versionLabel: normalizeOptionalText(item.variant) ?? "",
        position: Number(bundleItem.position || 1),
        addInfo: normalizeText(bundleItem.addInfo ?? bundleItem.addinfo),
      },
    });
  }
}
