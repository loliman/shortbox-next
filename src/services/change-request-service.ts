import {
  asRecord,
  buildMarvelFandomUrl,
  classifyChangeRequest,
  parseJsonRecord,
  parseWatchdogFinding,
  readText,
  type ChangeRequestCategory,
  type ChangeRequestFilterCategory,
  type ChangeRequestSource,
  type ParsedWatchdogFinding,
  type WatchdogKind,
} from "../util/change-requests";

export {
  asRecord,
  buildMarvelFandomUrl,
  classifyChangeRequest,
  parseJsonRecord,
  parseWatchdogFinding,
  readText,
  type ChangeRequestCategory,
  type ChangeRequestFilterCategory,
  type ChangeRequestSource,
  type ParsedWatchdogFinding,
  type WatchdogKind,
};

export interface IssueFieldDiff {
  path: string;
  label: string;
  category: "issue" | "story";
  before: string;
  after: string;
}

const ISSUE_FIELD_LABELS: Array<{ key: string; label: string; skipForUs?: boolean }> = [
  { key: "title", label: "Titel" },
  { key: "number", label: "Nummer" },
  { key: "format", label: "Format", skipForUs: true },
  { key: "variant", label: "Variant", skipForUs: true },
  { key: "releasedate", label: "Erscheinungsdatum" },
  { key: "pages", label: "Seiten" },
  { key: "price", label: "Preis" },
  { key: "currency", label: "Währung" },
  { key: "isbn", label: "ISBN" },
  { key: "limitation", label: "Limitierung" },
  { key: "comicguideid", label: "ComicGuide-ID" },
  { key: "gcdid", label: "GCD-ID" },
  { key: "addinfo", label: "Zusatzinfo" },
];

export function isUsIssueRecord(value: unknown): boolean {
  const record = asRecord(value);
  if (!record) return false;
  const series = asRecord(record.series);
  if (!series) return false;
  const publisher = asRecord(series.publisher);
  if (!publisher) return false;
  return Boolean(publisher.us);
}

function normalizeDisplayValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "Ja" : "Nein";
  if (typeof value === "number") return value === 0 ? "" : String(value);
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "1900-01-01") return "";
    return trimmed;
  }
  if (Array.isArray(value)) {
    return value
      .map((entry) => normalizeDisplayValue(entry))
      .filter((entry) => entry.length > 0)
      .join(", ");
  }
  return JSON.stringify(value);
}

function formatPeopleList(value: unknown): string {
  if (!Array.isArray(value)) return "";
  return value
    .map((entry) => {
      const rec = asRecord(entry);
      if (!rec) return "";
      const name = readText(rec.name);
      if (!name) return "";
      const types = Array.isArray(rec.type)
        ? rec.type.map((t) => readText(t)).filter(Boolean).join("/")
        : readText(rec.role || rec.type);
      return types ? `${name} (${types})` : name;
    })
    .filter(Boolean)
    .join(", ");
}

function formatParentSummary(value: unknown): string {
  const parent = asRecord(value);
  if (!parent) return "";
  const issue = asRecord(parent.issue);
  const series = asRecord(issue?.series);
  const seriesTitle = readText(series?.title);
  const volume = readText(series?.volume);
  const issueNumber = readText(issue?.number);
  const storyTitle = readText(parent.title);

  const issuePart = [seriesTitle, volume ? `Vol. ${volume}` : "", issueNumber ? `#${issueNumber}` : ""]
    .filter(Boolean)
    .join(" ");
  if (issuePart && storyTitle) return `${issuePart} – ${storyTitle}`;
  return issuePart || storyTitle;
}

export function computeIssueFieldDiffs(
  beforeRaw: Record<string, unknown> | null | undefined,
  afterRaw: Record<string, unknown> | null | undefined,
  isUs = false
): IssueFieldDiff[] {
  const before = beforeRaw || {};
  const after = afterRaw || {};
  const diffs: IssueFieldDiff[] = [];

  for (const field of ISSUE_FIELD_LABELS) {
    if (isUs && field.skipForUs) continue;
    const beforeVal = normalizeDisplayValue(before[field.key]);
    const afterVal = normalizeDisplayValue(after[field.key]);
    if (beforeVal !== afterVal) {
      diffs.push({
        path: field.key,
        label: field.label,
        category: "issue",
        before: beforeVal || "—",
        after: afterVal || "—",
      });
    }
  }

  if (!isUs) {
    const beforeStories = Array.isArray(before.stories) ? before.stories : [];
    const afterStories = Array.isArray(after.stories) ? after.stories : [];
    const maxLen = Math.max(beforeStories.length, afterStories.length);

    for (let i = 0; i < maxLen; i += 1) {
      const bStory = asRecord(beforeStories[i]);
      const aStory = asRecord(afterStories[i]);
      const storyNum = readText(aStory?.number ?? bStory?.number) || String(i + 1);
      const prefix = `Story #${storyNum}`;

      if (!bStory && aStory) {
        diffs.push({
          path: `stories[${i}]`,
          label: `${prefix} (Neu)`,
          category: "story",
          before: "—",
          after: readText(aStory.title) || formatParentSummary(aStory.parent) || "Neue Story",
        });
        continue;
      }

      if (bStory && !aStory) {
        diffs.push({
          path: `stories[${i}]`,
          label: `${prefix} (Entfernt)`,
          category: "story",
          before: readText(bStory.title) || formatParentSummary(bStory.parent) || "Story",
          after: "—",
        });
        continue;
      }

      if (!bStory || !aStory) continue;

      const storyFields: Array<{ key: string; label: string; formatter?: (v: unknown) => string }> = [
        { key: "title", label: `${prefix}: Titel` },
        { key: "part", label: `${prefix}: Teil` },
        { key: "addinfo", label: `${prefix}: Zusatzinfo` },
        { key: "exclusive", label: `${prefix}: Exklusiv` },
        { key: "individuals", label: `${prefix}: Mitwirkende`, formatter: formatPeopleList },
        { key: "appearances", label: `${prefix}: Auftritte`, formatter: formatPeopleList },
        { key: "parent", label: `${prefix}: US-Vorlage`, formatter: formatParentSummary },
      ];

      for (const sf of storyFields) {
        const bVal = sf.formatter
          ? sf.formatter(bStory[sf.key])
          : normalizeDisplayValue(bStory[sf.key]);
        const aVal = sf.formatter
          ? sf.formatter(aStory[sf.key])
          : normalizeDisplayValue(aStory[sf.key]);
        if (bVal !== aVal) {
          diffs.push({
            path: `stories[${i}].${sf.key}`,
            label: sf.label,
            category: "story",
            before: bVal || "—",
            after: aVal || "—",
          });
        }
      }
    }
  }

  return diffs;
}

export function computeIssuePatch(
  originalIssue: Record<string, unknown>,
  proposedItem: Record<string, unknown>
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};

  if (proposedItem.id !== undefined) patch.id = proposedItem.id;
  if (proposedItem.variantId !== undefined) patch.variantId = proposedItem.variantId;
  if (proposedItem.number !== undefined) patch.number = proposedItem.number;
  if (proposedItem.format !== undefined) patch.format = proposedItem.format;
  if (proposedItem.variant !== undefined) patch.variant = proposedItem.variant;
  if (proposedItem.series !== undefined) patch.series = proposedItem.series;

  const isUs = isUsIssueRecord(originalIssue);
  const diffKeys = ISSUE_FIELD_LABELS.map((f) => f.key);

  for (const key of diffKeys) {
    if (key in patch) continue;
    const origVal = normalizeDisplayValue(originalIssue[key]);
    const propVal = normalizeDisplayValue(proposedItem[key]);
    if (origVal !== propVal && proposedItem[key] !== undefined) {
      patch[key] = proposedItem[key];
    }
  }

  if (!isUs && Array.isArray(proposedItem.stories)) {
    const storyDiffs = computeIssueFieldDiffs(
      { stories: originalIssue.stories },
      { stories: proposedItem.stories },
      false
    );
    if (storyDiffs.length > 0) {
      patch.stories = proposedItem.stories;
    }
  }

  return patch;
}

export function buildIssueSubtitle(issue: Record<string, unknown> | null | undefined): string {
  if (!issue) return "";
  const format = readText(issue.format) || "-";
  const variant = readText(issue.variant);
  const variantText = variant ? `(${variant} Variant)` : "(Reguläre Ausgabe)";
  return `${format} ${variantText}`;
}
