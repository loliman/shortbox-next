export type ChangeRequestSource = "user_report" | "wiki_watchdog";

export type WatchdogKind = "wiki_renamed" | "content_changed" | "missing";

export type ChangeRequestCategory =
  | "user_report"
  | "wiki_renamed"
  | "wiki_content_changed"
  | "wiki_missing";

export type ChangeRequestFilterCategory = "all" | ChangeRequestCategory;

export interface WatchdogFieldDiff {
  path: string;
  label: string;
  category?: string;
  before: string;
  after: string;
}

export interface ParsedWatchdogFinding {
  source: "us-wiki-watchdog";
  kind: WatchdogKind;
  entityType: "SERIES" | "ISSUE";
  entityId: string;
  label: string;
  wikiPageId: number | null;
  localWikiTitle: string | null;
  fandomWikiTitle: string | null;
  localWikiRevId: number | null;
  fandomWikiRevId: number | null;
  wikiUrl: string | null;
  diffs?: WatchdogFieldDiff[];
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function parseJsonRecord(value: unknown): Record<string, unknown> | null {
  const direct = asRecord(value);
  if (direct) return direct;
  if (typeof value !== "string") return null;
  try {
    return asRecord(JSON.parse(value));
  } catch {
    return null;
  }
}

export function readText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value).trim();
  return "";
}

function readOptionalNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function buildMarvelFandomUrl(
  wikiTitle: string | null,
  wikiPageId: number | null
): string | null {
  const cleanTitle = wikiTitle?.trim();
  if (cleanTitle) {
    return `https://marvel.fandom.com/wiki/${encodeURIComponent(cleanTitle.replace(/ /g, "_"))}`;
  }
  if (wikiPageId != null && wikiPageId > 0) {
    return `https://marvel.fandom.com/wiki/?curid=${wikiPageId}`;
  }
  return null;
}

export function parseWatchdogFinding(
  changeRequest: unknown,
  fallbackType?: unknown
): ParsedWatchdogFinding | null {
  const record = parseJsonRecord(changeRequest);
  if (!record || record.source !== "us-wiki-watchdog") return null;

  const rawKind = readText(record.kind);
  let kind: WatchdogKind = "content_changed";
  if (rawKind === "wiki_renamed" || rawKind === "renamed") {
    kind = "wiki_renamed";
  } else if (rawKind === "missing" || rawKind === "wiki_missing") {
    kind = "missing";
  } else if (rawKind === "content_changed" || rawKind === "wiki_content_changed") {
    kind = "content_changed";
  }

  const rawType = readText(fallbackType).toUpperCase();
  const entityType: "SERIES" | "ISSUE" =
    rawType === "SERIES" || record.seriesId != null ? "SERIES" : "ISSUE";

  const entityId = readText(
    entityType === "SERIES" ? (record.seriesId ?? record.entityId) : (record.issueId ?? record.entityId)
  );

  const wikiPageId = readOptionalNumber(record.wikiPageId);
  const localWikiTitle = readText(record.localWikiTitle) || null;
  const fandomWikiTitle = readText(record.fandomWikiTitle) || null;
  const localWikiRevId = readOptionalNumber(record.localWikiRevId);
  const fandomWikiRevId = readOptionalNumber(record.fandomWikiRevId);
  const label = readText(record.label) || localWikiTitle || fandomWikiTitle || "Unbekannter Eintrag";

  const diffs: WatchdogFieldDiff[] | undefined = Array.isArray(record.diffs)
    ? record.diffs
        .map((d) => asRecord(d))
        .filter((d): d is Record<string, unknown> => d !== null)
        .map((d) => ({
          path: readText(d.path),
          label: readText(d.label),
          category: readText(d.category) || undefined,
          before: readText(d.before) || "—",
          after: readText(d.after) || "—",
        }))
        .filter((d) => d.label.length > 0)
    : undefined;

  return {
    source: "us-wiki-watchdog",
    kind,
    entityType,
    entityId,
    label,
    wikiPageId,
    localWikiTitle,
    fandomWikiTitle,
    localWikiRevId,
    fandomWikiRevId,
    wikiUrl: buildMarvelFandomUrl(fandomWikiTitle ?? localWikiTitle, wikiPageId),
    ...(diffs && diffs.length > 0 ? { diffs } : {}),
  };
}

export function classifyChangeRequest(entry: {
  type?: unknown;
  changeRequest?: unknown;
}): ChangeRequestCategory {
  const watchdog = parseWatchdogFinding(entry.changeRequest, entry.type);
  if (!watchdog) return "user_report";

  if (watchdog.kind === "wiki_renamed") return "wiki_renamed";
  if (watchdog.kind === "missing") return "wiki_missing";
  return "wiki_content_changed";
}
