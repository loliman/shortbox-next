import { Prisma } from "@prisma/client";
import "server-only";

import { prisma } from "../prisma/client";
import { editIssue } from "./issues-write";
import {
  mergeChangeRequestPatch,
  readCurrentIssueSnapshotForChangeRequest,
} from "../read/change-requests-read";
import { parseIssuePageTitle, parseSeriesPageTitle } from "./marvel-crawler-parse";
import { crawlIssue, crawlSeries } from "./marvel-crawler";
import type { CrawledIssue, CrawledSeries } from "./marvel-crawler-types";
import { applyIssueWikiSnapshot, applySeriesWikiSnapshot } from "./us-wiki-snapshot";
import { buildDetailPageUrl } from "../url-builder";
import { Result, success, failure } from "@/src/util/result";
import {
  classifyChangeRequest,
  parseWatchdogFinding,
  type ChangeRequestFilterCategory,
} from "@/src/util/change-requests";

type ChangeRequestInput = {
  issue?: Record<string, unknown>;
  item?: Record<string, unknown>;
  note?: string;
};

export async function createIssueChangeRequest(
  input: ChangeRequestInput
): Promise<Result<{ id: string; issueId: string; createdAt: string; type: string; changeRequest: Prisma.JsonValue }>> {
  try {
    const issueId = toIssueId(input.issue);
    if (!issueId) {
      throw new Error("Issue-ID fehlt");
    }

    const trimmedNote = typeof input.note === "string" ? input.note.trim() : "";
    const payload = {
      issue: (input.issue || {}) as Prisma.InputJsonValue,
      item: (input.item || {}) as Prisma.InputJsonValue,
      ...(trimmedNote ? { note: trimmedNote } : {}),
    } as Prisma.InputJsonValue;

    const rows = await prisma.$queryRaw<
      Array<{
        id: number;
        fk_issue: bigint;
        createdat: Date;
        type: string;
        changerequest: Prisma.JsonValue;
      }>
    >(Prisma.sql`
      INSERT INTO shortbox.changerequests (fk_issue, createdat, type, changerequest)
      VALUES (${BigInt(issueId)}, ${new Date()}, ${"ISSUE"}, ${JSON.stringify(payload)}::jsonb)
      RETURNING id, fk_issue, createdat, type, changerequest
    `);

    const created = rows[0];
    if (!created) {
      throw new Error("Change Request konnte nicht erstellt werden");
    }

    return success({
      id: String(created.id),
      issueId: String(created.fk_issue),
      createdAt: created.createdat.toISOString(),
      type: created.type,
      changeRequest: created.changerequest,
    });
  } catch (error) {
    return failure(error as Error);
  }
}

export async function discardChangeRequestById(id: unknown): Promise<Result<boolean>> {
  try {
    const numericId = Number(id);
    if (!Number.isFinite(numericId) || Math.trunc(numericId) <= 0) {
      throw new Error("Ungültige Change-Request-ID");
    }

    await prisma.changeRequest.delete({
      where: {
        id: Math.trunc(numericId),
      },
    });

    return success(true);
  } catch (error) {
    return failure(error as Error);
  }
}

export async function discardChangeRequestsBulk(params: {
  ids?: unknown[];
  category?: ChangeRequestFilterCategory;
}): Promise<Result<{ deletedCount: number }>> {
  try {
    if (Array.isArray(params.ids) && params.ids.length > 0) {
      const validIds = params.ids
        .map((val) => Number(val))
        .filter((num) => Number.isFinite(num) && Math.trunc(num) > 0)
        .map((num) => Math.trunc(num));

      if (validIds.length === 0) {
        throw new Error("Keine gültigen Change-Request-IDs angegeben");
      }

      const result = await prisma.changeRequest.deleteMany({
        where: { id: { in: validIds } },
      });
      return success({ deletedCount: result.count });
    }

    if (params.category) {
      if (params.category === "all") {
        const result = await prisma.changeRequest.deleteMany({});
        return success({ deletedCount: result.count });
      }

      const rows = await prisma.changeRequest.findMany({
        select: { id: true, type: true, changeRequest: true },
      });
      const matchingIds = rows
        .filter(
          (row) =>
            classifyChangeRequest({ type: row.type, changeRequest: row.changeRequest }) ===
            params.category
        )
        .map((row) => row.id);

      if (matchingIds.length === 0) {
        return success({ deletedCount: 0 });
      }

      const result = await prisma.changeRequest.deleteMany({
        where: { id: { in: matchingIds } },
      });
      return success({ deletedCount: result.count });
    }

    throw new Error("Weder IDs noch Kategorie für Bulk-Verwerfen angegeben");
  } catch (error) {
    return failure(error as Error);
  }
}

export async function acceptChangeRequestById(id: unknown): Promise<Result<unknown>> {
  try {
    const numericId = Number(id);
    if (!Number.isFinite(numericId) || Math.trunc(numericId) <= 0) {
      throw new Error("Ungültige Change-Request-ID");
    }

    const entry = await prisma.changeRequest.findUnique({
      where: {
        id: Math.trunc(numericId),
      },
    });
    if (!entry) {
      throw new Error("Change Request nicht gefunden");
    }

    const watchdog = parseWatchdogFinding(entry.changeRequest, entry.type);
    if (watchdog) {
      const now = new Date();
      const rawPayload = asRecord(
        typeof entry.changeRequest === "string"
          ? safeJsonParse(entry.changeRequest)
          : entry.changeRequest
      );

      let crawledSeries = (asRecord(rawPayload?.crawledSeries) as CrawledSeries | null) ?? null;
      let crawledIssue = (asRecord(rawPayload?.crawledIssue) as CrawledIssue | null) ?? null;

      // Fallback for legacy ChangeRequests created before snapshot diffs were stored
      if (
        (watchdog.kind === "wiki_renamed" || watchdog.kind === "content_changed") &&
        watchdog.fandomWikiTitle
      ) {
        if (watchdog.entityType === "SERIES" && !crawledSeries) {
          const parsedSeries = parseSeriesPageTitle(watchdog.fandomWikiTitle);
          if (parsedSeries) {
            crawledSeries = await crawlSeries(parsedSeries.seriesTitle, parsedSeries.volume).catch(
              () => null
            );
          }
        } else if (watchdog.entityType === "ISSUE" && !crawledIssue) {
          const parsedIssue = parseIssuePageTitle(watchdog.fandomWikiTitle);
          if (parsedIssue) {
            crawledIssue = await crawlIssue(
              parsedIssue.seriesTitle,
              parsedIssue.volume,
              parsedIssue.issueNumber,
              {
                pageTitleResolution: {
                  requestedPageTitle: watchdog.fandomWikiTitle,
                  resolvedPageTitle: watchdog.fandomWikiTitle,
                  wikiPageId: watchdog.wikiPageId ?? undefined,
                  wikiRevId: watchdog.fandomWikiRevId ?? undefined,
                },
              }
            ).catch(() => null);
          }
        }
      }

      await prisma.$transaction(async (tx) => {
        if (watchdog.kind === "wiki_renamed" || watchdog.kind === "content_changed") {
          const isRenamed = watchdog.kind === "wiki_renamed";
          if (watchdog.entityType === "SERIES" && watchdog.entityId) {
            await applySeriesWikiSnapshot(
              BigInt(watchdog.entityId),
              crawledSeries,
              {
                renamed: isRenamed,
                fandomWikiTitle: watchdog.fandomWikiTitle,
                fandomWikiRevId: watchdog.fandomWikiRevId,
                now,
              },
              tx
            );
          } else {
            const targetIssueId = watchdog.entityId ? BigInt(watchdog.entityId) : entry.fkIssue;
            await applyIssueWikiSnapshot(
              targetIssueId,
              crawledIssue,
              {
                renamed: isRenamed,
                fandomWikiTitle: watchdog.fandomWikiTitle,
                fandomWikiRevId: watchdog.fandomWikiRevId,
                now,
              },
              tx
            );
          }
        } else if (watchdog.kind === "missing") {
          const clearData = {
            wikiPageId: null,
            wikiTitle: null,
            wikiRevId: null,
            wikiCheckedAt: now,
          };
          if (watchdog.entityType === "SERIES" && watchdog.entityId) {
            await tx.series.update({
              where: { id: BigInt(watchdog.entityId) },
              data: clearData,
            });
          } else {
            const targetIssueId = watchdog.entityId ? BigInt(watchdog.entityId) : entry.fkIssue;
            await tx.issue.update({
              where: { id: targetIssueId },
              data: clearData,
            });
          }
        }

        await tx.changeRequest.delete({
          where: { id: entry.id },
        });
      });

      const targetIssueIdForUrl =
        watchdog.entityType === "ISSUE" && watchdog.entityId
          ? BigInt(watchdog.entityId)
          : entry.fkIssue;
      const issueUrl = await resolveIssueDetailUrl(targetIssueIdForUrl);

      return success({ id: String(entry.id), kind: watchdog.kind, accepted: true, issueUrl });
    }

    const parsed = parseChangeRequestPayload(entry.changeRequest);
    if (!parsed.issue || !parsed.item) {
      throw new Error("Change Request enthält keine gültigen Issue-Daten");
    }

    const currentSnapshot = await readCurrentIssueSnapshotForChangeRequest(
      entry.fkIssue,
      parsed.item.variantId,
      parsed.item.format,
      parsed.item.variant
    );

    const mergedItem = currentSnapshot
      ? mergeChangeRequestPatch(currentSnapshot, parsed.item)
      : parsed.item;

    const itemToEdit = {
      ...mergedItem,
      id: parsed.item.id ?? parsed.issue.id ?? String(entry.fkIssue),
    };

    const updatedIssueResult = await editIssue(itemToEdit as Parameters<typeof editIssue>[0]);
    if (!updatedIssueResult.success) {
      return updatedIssueResult;
    }

    await prisma.changeRequest.delete({
      where: {
        id: entry.id,
      },
    });

    const issueUrl = await resolveIssueDetailUrl(entry.fkIssue);
    return success({
      ...(asRecord(updatedIssueResult.data) ?? { item: updatedIssueResult.data }),
      issueUrl,
    });
  } catch (error) {
    return failure(error as Error);
  }
}

export async function acceptChangeRequestsBulk(params: {
  ids?: unknown[];
  category?: ChangeRequestFilterCategory;
}): Promise<Result<{ acceptedCount: number; failedCount: number }>> {
  try {
    let targetIds: number[] = [];

    if (Array.isArray(params.ids) && params.ids.length > 0) {
      targetIds = params.ids
        .map((val) => Number(val))
        .filter((num) => Number.isFinite(num) && Math.trunc(num) > 0)
        .map((num) => Math.trunc(num));
    } else if (params.category) {
      const rows = await prisma.changeRequest.findMany({
        select: { id: true, type: true, changeRequest: true },
      });
      targetIds = rows
        .filter(
          (row) =>
            params.category === "all" ||
            classifyChangeRequest({ type: row.type, changeRequest: row.changeRequest }) ===
              params.category
        )
        .map((row) => row.id);
    }

    let acceptedCount = 0;
    let failedCount = 0;

    for (const id of targetIds) {
      const res = await acceptChangeRequestById(id);
      if (res.success) {
        acceptedCount += 1;
      } else {
        failedCount += 1;
      }
    }

    return success({ acceptedCount, failedCount });
  } catch (error) {
    return failure(error as Error);
  }
}

async function resolveIssueDetailUrl(issueId: bigint): Promise<string | null> {
  const row = await prisma.issue.findUnique({
    where: { id: issueId },
    select: {
      number: true,
      preferredFormat: true,
      preferredVariantLabel: true,
      series: {
        select: {
          title: true,
          startYear: true,
          volume: true,
          publisher: {
            select: {
              name: true,
              original: true,
            },
          },
        },
      },
      variants: {
        orderBy: [{ id: "asc" }],
        take: 1,
        select: {
          format: true,
          variantLabel: true,
        },
      },
    },
  });

  if (!row?.series?.publisher?.name || !row.series.title) return null;

  const firstVariant = row.variants[0];
  return buildDetailPageUrl({
    locale: row.series.publisher.original ? "us" : "de",
    publisherName: row.series.publisher.name,
    seriesTitle: row.series.title,
    seriesYear: Number(row.series.startYear),
    seriesVolume: Number(row.series.volume),
    issueNumber: row.number,
    format: row.preferredFormat ?? firstVariant?.format ?? undefined,
    variant: row.preferredVariantLabel ?? firstVariant?.variantLabel ?? undefined,
  });
}

function toIssueId(issue: Record<string, unknown> | undefined) {
  const parsed = Number(issue?.id);
  if (!Number.isFinite(parsed) || Math.trunc(parsed) <= 0) return 0;
  return Math.trunc(parsed);
}

function parseChangeRequestPayload(value: unknown): {
  issue?: Record<string, unknown>;
  item?: Record<string, unknown>;
} {
  const parsed = asRecord(typeof value === "string" ? safeJsonParse(value) : value);
  return {
    issue: asRecord(parsed?.issue) || undefined,
    item: asRecord(parsed?.item) || undefined,
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function safeJsonParse(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
