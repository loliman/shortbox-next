import type { Prisma, PrismaClient } from "@prisma/client";
import "server-only";

import { normalizeOptionalText, normalizeText } from "./issues-write-shared";

type PrismaExecutor = Prisma.TransactionClient | PrismaClient;

type BundlePublisherRef = {
  name?: string | null;
  us?: boolean | null;
};

export type BundleItemInput = {
  position?: number | string | null;
  rawTitle?: string | null;
  addInfo?: string | null;
  addinfo?: string | null;
  containedIssue?: {
    number?: string | null;
    series?: {
      title?: string | null;
      volume?: number | string | null;
      publisher?: BundlePublisherRef | null;
    } | null;
  } | null;
};

/**
 * Builds the Prisma `where` clause for clearing existing bundle items of a variant
 * (including legacy rows without `fkBundleVariant` matching the version label).
 */
export function buildBundleItemDeleteWhere(
  bundleIssueId: number,
  bundleVariantId: number,
  variant?: string | null,
): Prisma.IssueBundleItemWhereInput {
  const normalizedVariantLabel = normalizeOptionalText(variant) ?? "";

  return {
    fkBundleIssue: BigInt(bundleIssueId),
    OR: [
      { fkBundleVariant: BigInt(bundleVariantId) },
      {
        fkBundleVariant: null,
        versionLabel: normalizedVariantLabel,
      },
    ],
  };
}

/**
 * Builds the normalized Prisma payload for creating a single `IssueBundleItem` row.
 */
export function buildBundleItemCreateData(params: {
  bundleIssueId: number;
  bundleVariantId: number;
  containedIssueId: bigint | null;
  bundleItem: BundleItemInput;
  variant?: string | null;
}): Prisma.IssueBundleItemUncheckedCreateInput {
  const { bundleIssueId, bundleVariantId, containedIssueId, bundleItem, variant } = params;

  return {
    fkBundleIssue: BigInt(bundleIssueId),
    fkBundleVariant: BigInt(bundleVariantId),
    fkContainedIssue: containedIssueId,
    rawTitle: normalizeText(bundleItem.rawTitle),
    versionLabel: normalizeOptionalText(variant) ?? "",
    position: Number(bundleItem.position || 1),
    addInfo: normalizeText(bundleItem.addInfo ?? bundleItem.addinfo),
  };
}

async function resolveContainedIssueId(
  containedIssue: NonNullable<BundleItemInput["containedIssue"]>,
  executor: PrismaExecutor,
): Promise<bigint | null> {
  const publisher = containedIssue.series?.publisher;
  const containedPub = await executor.publisher.findFirst({
    where: {
      name: normalizeText(publisher?.name),
      ...(typeof publisher?.us === "boolean" ? { original: publisher.us } : {}),
    },
  });
  if (!containedPub) return null;

  const containedSeries = await executor.series.findFirst({
    where: {
      title: normalizeText(containedIssue.series?.title),
      volume: BigInt(Number(containedIssue.series?.volume ?? 0)),
      fkPublisher: containedPub.id,
    },
  });
  if (!containedSeries) return null;

  const resolvedContainedIssue = await executor.issue.findFirst({
    where: {
      fkSeries: containedSeries.id,
      number: normalizeText(containedIssue.number),
    },
  });

  return resolvedContainedIssue ? resolvedContainedIssue.id : null;
}

/**
 * Replaces all bundle items for a German bundle variant and resolves contained issue links.
 */
export async function syncBundleItems(
  bundleIssueId: number,
  bundleVariantId: number,
  item: { variant?: string | null; bundleItems?: BundleItemInput[] },
  executor: PrismaExecutor,
) {
  const inputBundleItems = Array.isArray(item.bundleItems) ? item.bundleItems : [];

  await executor.issueBundleItem.deleteMany({
    where: buildBundleItemDeleteWhere(bundleIssueId, bundleVariantId, item.variant),
  });

  if (inputBundleItems.length === 0) {
    return;
  }

  for (const bundleItem of inputBundleItems) {
    const containedIssueId = bundleItem.containedIssue
      ? await resolveContainedIssueId(bundleItem.containedIssue, executor)
      : null;

    await executor.issueBundleItem.create({
      data: buildBundleItemCreateData({
        bundleIssueId,
        bundleVariantId,
        containedIssueId,
        bundleItem,
        variant: item.variant,
      }),
    });
  }
}
