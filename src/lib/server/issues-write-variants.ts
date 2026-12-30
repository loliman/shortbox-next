import type { Prisma, PrismaClient } from "@prisma/client";
import "server-only";

import { parsePaniniProductCode } from "../../util/paniniCode";
import {
  coerceReleaseDateForDb,
  normalizeBigInt,
  normalizeFloat,
  normalizeOptionalText,
  normalizeText,
} from "./issues-write-shared";

type PrismaExecutor = Prisma.TransactionClient | PrismaClient;

export type VariantWriteInput = {
  variantId?: string | number | null;
  format?: string | null;
  variant?: string | null;
  releasedate?: string | null;
  pages?: number | null;
  price?: number | null;
  currency?: string | null;
  comicguideid?: string | number | null;
  gcdid?: string | number | null;
  isbn?: string | null;
  productcode?: string | null;
  limitation?: string | null;
  addinfo?: string | null;
  verified?: boolean;
  collected?: boolean;
};

/**
 * Builds the Prisma `where` clause matching a variant's `(fkIssue, format, variantLabel)` identity,
 * treating empty/null variant labels equivalently.
 */
export function buildVariantIdentityWhere(
  fkIssue: bigint,
  format?: string | null,
  variant?: string | null,
): Prisma.VariantWhereInput {
  const normalizedVariant = normalizeOptionalText(variant);

  return {
    fkIssue,
    format: normalizeText(format),
    ...(normalizedVariant === null
      ? {
          OR: [{ variantLabel: null }, { variantLabel: "" }],
        }
      : {
          variantLabel: normalizedVariant,
        }),
  };
}

/**
 * Builds the Prisma `data` payload for updating an existing variant.
 * When `targetIssueId` is provided, re-parents the variant to that issue.
 */
export function buildVariantUpdateData(
  item: VariantWriteInput,
  targetIssueId?: bigint,
  now: Date = new Date(),
): Prisma.VariantUncheckedUpdateInput {
  return {
    ...(targetIssueId !== undefined ? { fkIssue: targetIssueId } : {}),
    format: normalizeText(item.format),
    variantLabel: normalizeOptionalText(item.variant),
    releaseDate: coerceReleaseDateForDb(item.releasedate),
    pages: normalizeBigInt(item.pages) ?? BigInt(0),
    price: normalizeFloat(item.price),
    currency: normalizeOptionalText(item.currency) ?? "",
    isbn: normalizeOptionalText(item.isbn) ?? "",
    limitation: normalizeBigInt(item.limitation),
    addInfo: normalizeOptionalText(item.addinfo) ?? "",
    updatedAt: now,
    ...(typeof item.verified === "boolean" ? { verified: item.verified } : {}),
    ...(typeof item.collected === "boolean" ? { collected: item.collected } : {}),
    ...(item.comicguideid === undefined
      ? {}
      : { comicGuideId: normalizeBigInt(item.comicguideid) }),
    ...(item.gcdid === undefined ? {} : { gcdId: normalizeBigInt(item.gcdid) }),
    ...(item.productcode === undefined
      ? {}
      : buildProductCodeFields(item.productcode)),
  };
}

function buildProductCodeFields(rawProductCode: string | null | undefined) {
  const parsed = parsePaniniProductCode(rawProductCode);
  return {
    productCode: parsed?.code ?? null,
    productCodeFamily: parsed?.family ?? null,
    productCodeNumber: parsed?.number ?? null,
  };
}

/**
 * Builds the Prisma `data` payload for creating a new variant under `fkIssue`.
 */
export function buildVariantCreateData(
  fkIssue: bigint,
  item: VariantWriteInput,
  now: Date = new Date(),
): Prisma.VariantUncheckedCreateInput {
  return {
    fkIssue,
    format: normalizeText(item.format),
    variantLabel: normalizeOptionalText(item.variant),
    releaseDate: coerceReleaseDateForDb(item.releasedate),
    pages: normalizeBigInt(item.pages) ?? BigInt(0),
    price: normalizeFloat(item.price),
    currency: normalizeOptionalText(item.currency) ?? "",
    comicGuideId: normalizeBigInt(item.comicguideid),
    gcdId: normalizeBigInt(item.gcdid),
    ...buildProductCodeFields(item.productcode),
    isbn: normalizeOptionalText(item.isbn) ?? "",
    limitation: normalizeBigInt(item.limitation),
    addInfo: normalizeOptionalText(item.addinfo) ?? "",
    verified: Boolean(item.verified),
    collected: typeof item.collected === "boolean" ? item.collected : null,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Resolves the target variant for `editIssue` by explicit `variantId`,
 * `(fkIssue, format, variantLabel)` identity, or single-variant fallback.
 */
export async function findVariantForEdit(
  fkIssue: bigint,
  item: Pick<VariantWriteInput, "variantId" | "format" | "variant">,
  tx: PrismaExecutor,
) {
  let existingVariant = null;
  const variantId = normalizeBigInt(item.variantId);
  if (variantId != null) {
    existingVariant = await tx.variant.findUnique({
      where: { id: variantId },
    });
  }

  if (!existingVariant) {
    existingVariant = await tx.variant.findFirst({
      where: buildVariantIdentityWhere(fkIssue, item.format, item.variant),
    });
  }

  if (!existingVariant) {
    const variants = await tx.variant.findMany({
      where: { fkIssue },
    });
    if (variants.length === 1) {
      existingVariant = variants[0];
    }
  }

  return existingVariant;
}

/**
 * Deletes all covers (and their individual links / child parent references) belonging to a variant.
 */
export async function deleteCoversForVariant(variantId: bigint, tx: PrismaExecutor) {
  const coverRows = await tx.cover.findMany({
    where: {
      fkVariant: variantId,
    },
    select: {
      id: true,
    },
  });
  const coverIds = coverRows.map((entry) => entry.id);

  if (coverIds.length === 0) {
    return;
  }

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
