import type { CrawledIssue, CrawledSeries } from "../lib/server/marvel-crawler-types";
import type {
  LocalUsIssueSnapshot,
  LocalUsSeriesSnapshot,
  LocalUsVariantSnapshot,
  LocalUsStorySnapshot,
  WikiFieldDiff,
} from "../types/us-wiki";

export type {
  LocalUsIssueSnapshot,
  LocalUsSeriesSnapshot,
  LocalUsVariantSnapshot,
  LocalUsStorySnapshot,
  WikiFieldDiff,
};

function normText(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function normDate(value: string | null | undefined): string {
  const trimmed = normText(value);
  if (!trimmed || trimmed === "1900-01-01") return "";
  return trimmed.slice(0, 10);
}

function normPrice(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value <= 0) return "";
  return value.toFixed(2);
}

function normPeopleList(items: Array<{ name?: string; type?: string | string[] }> | undefined): string {
  if (!items || items.length === 0) return "";
  const formatted = new Set<string>();
  for (const item of items) {
    const name = normText(item.name);
    if (!name) continue;
    const rawTypes = Array.isArray(item.type) ? item.type : [item.type ?? ""];
    const types = rawTypes.map((t) => normText(t).toUpperCase()).filter(Boolean);
    if (types.length === 0) {
      formatted.add(name);
    } else {
      for (const t of types) {
        formatted.add(`${name} (${t})`);
      }
    }
  }
  return Array.from(formatted).sort((a, b) => a.localeCompare(b)).join(", ");
}

function normAppearancesList(
  items: Array<{ name?: string; type?: string; role?: string }> | undefined
): string {
  if (!items || items.length === 0) return "";
  const formatted = new Set<string>();
  for (const item of items) {
    const name = normText(item.name);
    if (!name) continue;
    const type = normText(item.type).toUpperCase();
    const role = normText(item.role);
    const suffix = [type, role].filter(Boolean).join("/");
    formatted.add(suffix ? `${name} (${suffix})` : name);
  }
  return Array.from(formatted).sort((a, b) => a.localeCompare(b)).join(", ");
}

function normArcsList(items: Array<{ title?: string; type?: string }> | undefined): string {
  if (!items || items.length === 0) return "";
  const formatted = new Set<string>();
  for (const item of items) {
    const title = normText(item.title);
    if (!title) continue;
    const type = normText(item.type).toUpperCase();
    formatted.add(type ? `${title} (${type})` : title);
  }
  return Array.from(formatted).sort((a, b) => a.localeCompare(b)).join(", ");
}

function pushDiff(
  diffs: WikiFieldDiff[],
  path: string,
  label: string,
  category: WikiFieldDiff["category"],
  before: string,
  after: string
) {
  if (before === after) return;
  diffs.push({
    path,
    label,
    category,
    before: before || "—",
    after: after || "—",
  });
}

export function computeUsWikiSeriesDiffs(
  local: LocalUsSeriesSnapshot,
  remote: CrawledSeries
): WikiFieldDiff[] {
  const diffs: WikiFieldDiff[] = [];

  pushDiff(diffs, "series.title", "Serientitel", "series", normText(local.title), normText(remote.title));
  pushDiff(
    diffs,
    "series.volume",
    "Volume",
    "series",
    local.volume > 0 ? String(local.volume) : "",
    remote.volume > 0 ? String(remote.volume) : ""
  );
  pushDiff(
    diffs,
    "series.startYear",
    "Startjahr",
    "series",
    local.startYear > 0 ? String(local.startYear) : "",
    remote.startyear > 0 ? String(remote.startyear) : ""
  );
  pushDiff(
    diffs,
    "series.endYear",
    "Endjahr",
    "series",
    local.endYear > 0 ? String(local.endYear) : "",
    remote.endyear > 0 ? String(remote.endyear) : ""
  );
  pushDiff(diffs, "series.genre", "Genre", "series", normText(local.genre), normText(remote.genre));

  return diffs;
}

export function computeUsWikiIssueDiffs(
  local: LocalUsIssueSnapshot,
  remote: CrawledIssue
): WikiFieldDiff[] {
  const diffs: WikiFieldDiff[] = [];

  pushDiff(diffs, "issue.number", "Heftnummer", "issue", normText(local.number), normText(remote.number));
  pushDiff(
    diffs,
    "issue.legacyNumber",
    "Legacy-Nummer",
    "issue",
    normText(local.legacyNumber),
    normText(remote.legacyNumber)
  );

  const localPrimary = local.primaryVariant;
  pushDiff(
    diffs,
    "issue.releasedate",
    "Erscheinungsdatum",
    "issue",
    normDate(localPrimary?.releaseDate),
    normDate(remote.releasedate)
  );
  pushDiff(
    diffs,
    "issue.price",
    "Preis",
    "issue",
    normPrice(localPrimary?.price),
    normPrice(remote.price)
  );
  pushDiff(
    diffs,
    "issue.currency",
    "Währung",
    "issue",
    normText(localPrimary?.currency),
    normText(remote.currency)
  );

  pushDiff(
    diffs,
    "cover.url",
    "Cover-URL",
    "cover",
    normText(localPrimary?.coverUrl),
    normText(remote.cover?.url)
  );
  pushDiff(
    diffs,
    "cover.individuals",
    "Cover-Künstler",
    "cover",
    normPeopleList(localPrimary?.coverIndividuals),
    normPeopleList(remote.cover?.individuals)
  );

  pushDiff(
    diffs,
    "issue.individuals",
    "Heft-Mitwirkende",
    "issue",
    normPeopleList(local.individuals),
    normPeopleList(remote.individuals)
  );
  pushDiff(
    diffs,
    "issue.arcs",
    "Story-Arcs",
    "issue",
    normArcsList(local.arcs),
    normArcsList(remote.arcs)
  );

  // Variants (non-primary)
  const localNonPrimary = local.variants.filter(
    (v) => v.id !== localPrimary?.id && normText(v.variantLabel) !== ""
  );
  const localVariantByLabel = new Map<string, LocalUsVariantSnapshot>();
  for (const v of localNonPrimary) {
    localVariantByLabel.set(normText(v.variantLabel).toLowerCase(), v);
  }

  const remoteVariants = Array.isArray(remote.variants)
    ? (remote.variants as CrawledIssue[])
    : [];
  for (const rv of remoteVariants) {
    const label = normText(rv.variant);
    if (!label) continue;
    const key = label.toLowerCase();
    const lv = localVariantByLabel.get(key);
    if (!lv) {
      pushDiff(
        diffs,
        `variants.${key}`,
        `Variant „${label}“ (Neu)`,
        "variant",
        "",
        [
          normText(rv.cover?.url) ? "Cover" : "",
          normPeopleList(rv.cover?.individuals),
        ]
          .filter(Boolean)
          .join(": ") || label
      );
      continue;
    }

    pushDiff(
      diffs,
      `variants.${key}.coverUrl`,
      `Variant „${label}“: Cover-URL`,
      "variant",
      normText(lv.coverUrl),
      normText(rv.cover?.url)
    );
    pushDiff(
      diffs,
      `variants.${key}.coverIndividuals`,
      `Variant „${label}“: Cover-Künstler`,
      "variant",
      normPeopleList(lv.coverIndividuals),
      normPeopleList(rv.cover?.individuals)
    );
  }

  // Stories matched by number
  const localByNum = new Map<number, LocalUsStorySnapshot>();
  for (const s of local.stories) {
    localByNum.set(s.number, s);
  }
  const remoteByNum = new Map<number, CrawledIssue["stories"][number]>();
  for (const s of remote.stories ?? []) {
    remoteByNum.set(s.number, s);
  }

  const allNumbers = Array.from(new Set([...localByNum.keys(), ...remoteByNum.keys()])).sort(
    (a, b) => a - b
  );

  for (const num of allNumbers) {
    const ls = localByNum.get(num);
    const rs = remoteByNum.get(num);
    const prefix = `Story #${num}`;

    if (!ls && rs) {
      pushDiff(
        diffs,
        `stories[${num}]`,
        `${prefix} (Neu)`,
        "story",
        "",
        normText(rs.title) || "Neue Story"
      );
      continue;
    }

    if (ls && !rs) {
      pushDiff(
        diffs,
        `stories[${num}]`,
        `${prefix} (Entfernt)`,
        "story",
        normText(ls.title) || "Story",
        ""
      );
      continue;
    }

    if (!ls || !rs) continue;

    pushDiff(diffs, `stories[${num}].title`, `${prefix}: Titel`, "story", normText(ls.title), normText(rs.title));
    pushDiff(
      diffs,
      `stories[${num}].individuals`,
      `${prefix}: Mitwirkende`,
      "story",
      normPeopleList(ls.individuals),
      normPeopleList(rs.individuals)
    );
    pushDiff(
      diffs,
      `stories[${num}].appearances`,
      `${prefix}: Auftritte`,
      "story",
      normAppearancesList(ls.appearances),
      normAppearancesList(rs.appearances)
    );
  }

  return diffs;
}
