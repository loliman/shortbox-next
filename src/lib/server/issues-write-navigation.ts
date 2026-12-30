import "server-only";

import type { Prisma, PrismaClient } from "@prisma/client";

type PrismaExecutor = Prisma.TransactionClient | PrismaClient;

export interface NeighborIssueRefInput {
  id?: string | number | null;
  series?: {
    title?: string | null;
    volume?: number | string | null;
  } | null;
  number?: string | null;
}

export async function resolveNeighborIssueId(
  ref: NeighborIssueRefInput | null | undefined,
  publisherOriginal: boolean,
  tx: PrismaExecutor,
): Promise<bigint | null> {
  if (!ref) return null;

  const seriesTitle = typeof ref.series?.title === "string" ? ref.series.title.trim() : "";
  const number = typeof ref.number === "string" ? ref.number.trim() : "";

  if (seriesTitle && number) {
    const rawVol = ref.series?.volume;
    const parsedVol =
      rawVol !== null && rawVol !== undefined && rawVol !== ""
        ? Number.parseInt(String(rawVol), 10)
        : NaN;

    const matched = await tx.issue.findFirst({
      where: {
        number,
        series: {
          title: seriesTitle,
          ...(Number.isFinite(parsedVol) ? { volume: parsedVol } : {}),
          publisher: { original: publisherOriginal },
        },
      },
      select: { id: true },
    });
    if (matched) return matched.id;
  }

  if (ref.id !== null && ref.id !== undefined && ref.id !== "") {
    const parsedId = Number(ref.id);
    if (Number.isFinite(parsedId) && parsedId > 0) {
      return BigInt(Math.trunc(parsedId));
    }
  }

  return null;
}

export interface SyncIssueNavigationParams {
  issueId: bigint;
  isCreate: boolean;
  hasExplicitPrevProp: boolean;
  hasExplicitNextProp: boolean;
  requestedPrevId: bigint | null;
  requestedNextId: bigint | null;
  oldPrevId: bigint | null;
  oldNextId: bigint | null;
  shouldRecalculate: boolean;
  tx: PrismaExecutor;
}

/**
 * Resolves the automatic previous and next issue IDs for an issue using:
 * 1) Siblings in the same series (ordered by numberNumeric, number, id)
 * 2) Adjacent series volume (same title + publisher)
 * 3) Adjacent Panini product code in the same code family
 */
export async function findAutoNeighborsForIssue(
  issueId: bigint,
  tx: PrismaExecutor,
): Promise<{ prevId: bigint | null; nextId: bigint | null }> {
  const currentIssue = await tx.issue.findUnique({
    where: { id: issueId },
    select: {
      id: true,
      fkSeries: true,
      series: {
        select: {
          id: true,
          title: true,
          volume: true,
          fkPublisher: true,
        },
      },
      variants: {
        where: {
          productCodeFamily: { not: null },
          productCodeNumber: { not: null },
        },
        orderBy: [
          { variantLabel: "asc" },
          { productCodeNumber: "asc" },
          { id: "asc" },
        ],
        take: 1,
        select: {
          productCodeFamily: true,
          productCodeNumber: true,
        },
      },
    },
  });

  if (!currentIssue) return { prevId: null, nextId: null };

  let prevId: bigint | null = null;
  let nextId: bigint | null = null;

  if (currentIssue.fkSeries) {
    const siblings = await tx.issue.findMany({
      where: { fkSeries: currentIssue.fkSeries },
      orderBy: [{ numberNumeric: "asc" }, { number: "asc" }, { id: "asc" }],
      select: { id: true },
    });
    const idx = siblings.findIndex((s) => s.id === issueId);
    if (idx > 0) prevId = siblings[idx - 1].id;
    if (idx >= 0 && idx < siblings.length - 1) nextId = siblings[idx + 1].id;
  }

  const seriesTitle = currentIssue.series?.title;
  const fkPublisher = currentIssue.series?.fkPublisher;
  const seriesVolume = currentIssue.series?.volume;

  if (!prevId && seriesTitle && fkPublisher != null && seriesVolume != null) {
    const prevSeries = await tx.series.findFirst({
      where: {
        title: seriesTitle,
        fkPublisher,
        volume: { lt: seriesVolume },
      },
      orderBy: [{ volume: "desc" }, { startYear: "desc" }],
      select: { id: true },
    });
    if (prevSeries) {
      const lastIssue = await tx.issue.findFirst({
        where: { fkSeries: prevSeries.id },
        orderBy: [{ numberNumeric: "desc" }, { number: "desc" }, { id: "desc" }],
        select: { id: true },
      });
      if (lastIssue && lastIssue.id !== issueId) prevId = lastIssue.id;
    }
  }

  if (!nextId && seriesTitle && fkPublisher != null && seriesVolume != null) {
    const nextSeries = await tx.series.findFirst({
      where: {
        title: seriesTitle,
        fkPublisher,
        volume: { gt: seriesVolume },
      },
      orderBy: [{ volume: "asc" }, { startYear: "asc" }],
      select: { id: true },
    });
    if (nextSeries) {
      const firstIssue = await tx.issue.findFirst({
        where: { fkSeries: nextSeries.id },
        orderBy: [{ numberNumeric: "asc" }, { number: "asc" }, { id: "asc" }],
        select: { id: true },
      });
      if (firstIssue && firstIssue.id !== issueId) nextId = firstIssue.id;
    }
  }

  const codedVariant = currentIssue.variants[0];
  if (
    codedVariant?.productCodeFamily &&
    codedVariant.productCodeNumber != null
  ) {
    const family = codedVariant.productCodeFamily;
    const codeNumber = codedVariant.productCodeNumber;

    if (!prevId) {
      const prevCodeVariant = await tx.variant.findFirst({
        where: {
          productCodeFamily: family,
          productCodeNumber: { lt: codeNumber },
          fkIssue: { not: issueId },
        },
        orderBy: [{ productCodeNumber: "desc" }, { fkIssue: "desc" }],
        select: { fkIssue: true },
      });
      if (prevCodeVariant) prevId = prevCodeVariant.fkIssue;
    }

    if (!nextId) {
      const nextCodeVariant = await tx.variant.findFirst({
        where: {
          productCodeFamily: family,
          productCodeNumber: { gt: codeNumber },
          fkIssue: { not: issueId },
        },
        orderBy: [{ productCodeNumber: "asc" }, { fkIssue: "asc" }],
        select: { fkIssue: true },
      });
      if (nextCodeVariant) nextId = nextCodeVariant.fkIssue;
    }
  }

  return { prevId, nextId };
}

async function setSymmetricPrevLink(
  issueId: bigint,
  targetPrevId: bigint | null,
  tx: PrismaExecutor,
) {
  if (targetPrevId === issueId) return;

  await tx.issue.updateMany({
    where: { fkNextIssue: issueId },
    data: { fkNextIssue: null },
  });

  if (targetPrevId != null) {
    await tx.issue.updateMany({
      where: { fkPrevIssue: targetPrevId },
      data: { fkPrevIssue: null },
    });
    await tx.issue.update({
      where: { id: targetPrevId },
      data: { fkNextIssue: issueId },
    });
  }

  await tx.issue.update({
    where: { id: issueId },
    data: { fkPrevIssue: targetPrevId },
  });
}

async function setSymmetricNextLink(
  issueId: bigint,
  targetNextId: bigint | null,
  tx: PrismaExecutor,
) {
  if (targetNextId === issueId) return;

  await tx.issue.updateMany({
    where: { fkPrevIssue: issueId },
    data: { fkPrevIssue: null },
  });

  if (targetNextId != null) {
    await tx.issue.updateMany({
      where: { fkNextIssue: targetNextId },
      data: { fkNextIssue: null },
    });
    await tx.issue.update({
      where: { id: targetNextId },
      data: { fkPrevIssue: issueId },
    });
  }

  await tx.issue.update({
    where: { id: issueId },
    data: { fkNextIssue: targetNextId },
  });
}

/**
 * Synchronizes `fk_prev_issue` and `fk_next_issue` when creating or editing an issue.
 * Honors explicit editor overrides and recalculates neighbors when structural fields change.
 */
export async function syncIssueNavigationOnSave(params: SyncIssueNavigationParams) {
  const {
    issueId,
    isCreate,
    hasExplicitPrevProp,
    hasExplicitNextProp,
    requestedPrevId,
    requestedNextId,
    oldPrevId,
    oldNextId,
    shouldRecalculate,
    tx,
  } = params;

  const prevOverridden =
    hasExplicitPrevProp && (isCreate ? requestedPrevId != null : requestedPrevId !== oldPrevId);
  const nextOverridden =
    hasExplicitNextProp && (isCreate ? requestedNextId != null : requestedNextId !== oldNextId);

  if (!isCreate && shouldRecalculate && !prevOverridden && !nextOverridden) {
    // Bridge old neighbors if the moved/renumbered issue sat directly between them
    if (oldPrevId != null && oldNextId != null && oldPrevId !== oldNextId) {
      await tx.issue.updateMany({
        where: { id: oldPrevId, fkNextIssue: issueId },
        data: { fkNextIssue: oldNextId },
      });
      await tx.issue.updateMany({
        where: { id: oldNextId, fkPrevIssue: issueId },
        data: { fkPrevIssue: oldPrevId },
      });
    } else {
      if (oldPrevId != null) {
        await tx.issue.updateMany({
          where: { id: oldPrevId, fkNextIssue: issueId },
          data: { fkNextIssue: null },
        });
      }
      if (oldNextId != null) {
        await tx.issue.updateMany({
          where: { id: oldNextId, fkPrevIssue: issueId },
          data: { fkPrevIssue: null },
        });
      }
    }
  }

  const auto =
    isCreate || shouldRecalculate
      ? await findAutoNeighborsForIssue(issueId, tx)
      : { prevId: oldPrevId, nextId: oldNextId };

  const finalPrevId = prevOverridden ? requestedPrevId : auto.prevId;
  const finalNextId = nextOverridden ? requestedNextId : auto.nextId;

  if (prevOverridden || isCreate || shouldRecalculate) {
    await setSymmetricPrevLink(issueId, finalPrevId, tx);
  }
  if (nextOverridden || isCreate || shouldRecalculate) {
    await setSymmetricNextLink(issueId, finalNextId, tx);
  }
}
