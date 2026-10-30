import "server-only";

import { prisma } from "../prisma/client";
import { Prisma } from "@prisma/client";
import { normalizeIssueReleaseDate, normalizeRecordString } from "./issue-read-shared";

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function hasOwn(value: Record<string, unknown>, key: string) {
  return Object.hasOwn(value, key);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeForDiff(value: unknown): unknown {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return value.toISOString().slice(0, 10);
  }

  if (Array.isArray(value)) {
    return value.map((entry) => normalizeForDiff(entry));
  }

  const input = asRecord(value);
  if (input) {
    const normalized: Record<string, unknown> = {};
    for (const key of Object.keys(input).sort((left, right) => left.localeCompare(right, "de-DE"))) {
      normalized[key] = normalizeForDiff(input[key]);
    }
    return normalized;
  }

  if (typeof value === "string") {
    return value.trim();
  }

  return value;
}

function extractChangeRequestItem(value: unknown): Record<string, unknown> | null {
  const payload = asRecord(value);
  if (!payload) return null;

  const wrappedItem = asRecord(payload.item);
  if (wrappedItem) return wrappedItem;

  if (hasOwn(payload, "item")) return null;
  return payload;
}

function mergeRecords(base: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...base };

  for (const [key, patchValue] of Object.entries(patch)) {
    const baseValue = merged[key];

    if (Array.isArray(patchValue)) {
      merged[key] = patchValue;
      continue;
    }

    if (isPlainObject(baseValue) && isPlainObject(patchValue)) {
      merged[key] = mergeRecords(baseValue, patchValue);
      continue;
    }

    merged[key] = patchValue;
  }

  return merged;
}

function resolveChangeRequestItem(
  value: unknown,
  issue: Record<string, unknown> | null
): Record<string, unknown> | null {
  const changeItem = extractChangeRequestItem(value);
  if (!changeItem && !issue) return null;
  if (!changeItem) return issue ? asRecord(normalizeForDiff(issue)) : null;
  if (!issue) return asRecord(normalizeForDiff(changeItem));

  return asRecord(normalizeForDiff(mergeRecords(issue, changeItem)));
}

function normalizeChangeRequestPayload(
  value: unknown,
  issue: Record<string, unknown> | null
): Record<string, unknown> {
  const payload = asRecord(value) || {};
  const normalizedItem = resolveChangeRequestItem(payload, issue) || {};

  const nextPayload: Record<string, unknown> = {
    ...payload,
    item: normalizedItem,
  };

  if (issue) nextPayload.issue = issue;
  return nextPayload;
}

type ChangeRequestIssueRow = Prisma.IssueGetPayload<{
  include: {
    series: {
      include: {
        publisher: true;
      };
    };
    variants: true;
    stories: {
      include: {
        individuals: {
          include: {
            individual: true;
          };
        };
        appearances: {
          include: {
            appearance: true;
          };
        };
        parent: {
          include: {
            issue: {
              include: {
                series: true;
              };
            };
          };
        };
      };
    };
  };
}>;

function formatIssueRowForChangeRequest(
  row: ChangeRequestIssueRow,
  targetVariantId?: unknown,
  targetFormat?: unknown,
  targetVariantLabel?: unknown
): Record<string, unknown> {
  const matchedVariant =
    (targetVariantId != null
      ? row.variants.find((v) => String(v.id) === String(targetVariantId))
      : undefined) ??
    (targetFormat != null
      ? row.variants.find(
          (v) =>
            normalizeRecordString(v.format) === normalizeRecordString(targetFormat) &&
            normalizeRecordString(v.variantLabel) === normalizeRecordString(targetVariantLabel)
        )
      : undefined) ??
    row.variants[0] ??
    null;

  return {
    id: Number(row.id),
    variantId: matchedVariant ? String(matchedVariant.id) : undefined,
    title: normalizeRecordString(row.title),
    number: normalizeRecordString(row.number),
    format: normalizeRecordString(matchedVariant?.format),
    variant: normalizeRecordString(matchedVariant?.variantLabel),
    releasedate: normalizeIssueReleaseDate(matchedVariant?.releaseDate),
    pages: Number(matchedVariant?.pages || 0),
    price: matchedVariant?.price ? Number(matchedVariant.price) : 0,
    currency: normalizeRecordString(matchedVariant?.currency),
    isbn: normalizeRecordString(matchedVariant?.isbn),
    limitation: normalizeRecordString(matchedVariant?.limitation),
    comicguideid: Number(matchedVariant?.comicGuideId || 0),
    gcdid: Number(matchedVariant?.gcdId || 0),
    addinfo: normalizeRecordString(matchedVariant?.addInfo),
    series: {
      title: normalizeRecordString(row.series?.title),
      volume: Number(row.series?.volume || 0),
      startyear: Number(row.series?.startYear || 0),
      publisher: {
        name: normalizeRecordString(row.series?.publisher?.name),
        us: Boolean(row.series?.publisher?.original),
      },
    },
    stories: row.stories.map((story) => {
      const parent = story.parent;
      const parentIssue = parent?.issue;
      const parentSeries = parentIssue?.series;
      const mapped: Record<string, unknown> = {
        title: normalizeRecordString(story.title),
        addinfo: normalizeRecordString(story.addInfo),
        part: normalizeRecordString(story.part),
        number: Number(story.number || 0),
        exclusive: !parent,
        individuals: story.individuals.map((entry) => ({
          name: normalizeRecordString(entry.individual?.name),
          type: normalizeRecordString(entry.type) ? [normalizeRecordString(entry.type)] : [],
        })),
        appearances: story.appearances.map((entry) => ({
          name: normalizeRecordString(entry.appearance?.name),
          type: normalizeRecordString(entry.appearance?.type),
          role: normalizeRecordString(entry.role),
        })),
      };

      if (parent) {
        mapped.parent = {
          title: normalizeRecordString(parent.title),
          addinfo: normalizeRecordString(parent.addInfo),
          part: normalizeRecordString(parent.part),
          number: Number(parent.number || 0),
          issue: parentIssue
            ? {
                number: normalizeRecordString(parentIssue.number),
                series: parentSeries
                  ? {
                      title: normalizeRecordString(parentSeries.title),
                      volume: Number(parentSeries.volume || 0),
                    }
                  : null,
              }
            : null,
        };
      }

      return mapped;
    }),
  };
}

export async function readChangeRequests(options?: { order?: string | null; direction?: string | null }) {
  const directionInput = typeof options?.direction === "string" ? options.direction.toLowerCase() : "asc";
  const direction = directionInput === "desc" ? "desc" : "asc";
  const rows = await prisma.changeRequest.findMany({
    orderBy: [{ createdAt: direction }, { id: direction }],
  });

  if (rows.length === 0) return [];

  const issueIds = Array.from(new Set(rows.map((entry) => entry.fkIssue)));
  const issues = await prisma.issue.findMany({
    where: {
      id: { in: issueIds },
    },
    include: {
      series: {
        include: {
          publisher: true,
        },
      },
      variants: {
        orderBy: [{ format: "asc" }, { variantLabel: "asc" }, { id: "asc" }],
      },
      stories: {
        orderBy: [{ number: "asc" }, { id: "asc" }],
        include: {
          individuals: {
            include: {
              individual: true,
            },
          },
          appearances: {
            include: {
              appearance: true,
            },
          },
          parent: {
            include: {
              issue: {
                include: {
                  series: true,
                },
              },
            },
          },
        },
      },
    },
  });

  const issueRowsById = new Map<string, ChangeRequestIssueRow>();
  for (const row of issues) {
    issueRowsById.set(String(row.id), row);
  }

  return rows.map((entry) => {
    const rawRow = issueRowsById.get(String(entry.fkIssue));
    const changeItem = extractChangeRequestItem(entry.changeRequest);
    const loadedIssue = rawRow
      ? formatIssueRowForChangeRequest(
          rawRow,
          changeItem?.variantId,
          changeItem?.format,
          changeItem?.variant
        )
      : null;
    return {
      id: String(entry.id),
      issueId: String(entry.fkIssue),
      createdAt: entry.createdAt.toISOString(),
      type: entry.type,
      changeRequest: normalizeChangeRequestPayload(entry.changeRequest, loadedIssue),
    };
  });
}

export async function countChangeRequests() {
  return prisma.changeRequest.count();
}
