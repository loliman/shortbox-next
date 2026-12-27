import * as cheerio from "cheerio";
import type { AnyNode, Element } from "domhandler";
import type {
  CrawledAppearance,
  CrawledArc,
  CrawledIndividual,
  CrawledIssueReference,
  CrawledStoryReference,
} from "./marvel-crawler-types";

const STORY_TITLE_MAX_LENGTH = 255;
const APPEARANCE_NAME_MAX_LENGTH = 255;

export function ws(s: string) {
  return s.replaceAll(/\s+/g, " ").trim();
}

export function normalizeCrawlerEntityValue(raw: string): string {
  const collapsePunctuationSpacing = (value: string) => {
    let normalized = value;
    for (const punct of [",", ".", ";", ":", "!", "?"]) {
      normalized = normalized.replaceAll(` ${punct}`, punct);
    }
    return normalized;
  };

  const normalized = ws(
    collapsePunctuationSpacing(
      raw
        .replaceAll(/[\u00A0\u2007\u202F]/g, " ")
        .replaceAll(/[\u200B-\u200D\uFEFF]/g, "")
        .replaceAll(/[‘’`´]/g, "'")
        .replaceAll(/[“”]/g, '"')
        .replaceAll(/[‐‑–—]/g, "-")
        .replaceAll("( ", "(")
        .replaceAll(" )", ")"),
    ),
  );
  if (!normalized) return "";

  return normalized
    .split(" ")
    .map((token) => (token && /^[a-z]/.test(token) ? `${token[0].toUpperCase()}${token.slice(1)}` : token))
    .join(" ");
}

export function normalizeWikiHref(value: string | null | undefined): string {
  return ws(value || "").replace(/^https?:\/\/[^/]+/i, "");
}

export function isWikiHref(value: string | null | undefined): boolean {
  return normalizeWikiHref(value).startsWith("/wiki/");
}

export function extractWikiTitleFromHref(value: string | null | undefined): string {
  const normalizedHref = normalizeWikiHref(value);
  if (!normalizedHref.startsWith("/wiki/")) return "";

  const withoutPrefix = normalizedHref.replace(/^\/wiki\//, "");
  const withoutFragment = withoutPrefix.split("#")[0];
  const withoutQuery = withoutFragment.split("?")[0];
  if (!withoutQuery) return "";

  let decoded = withoutQuery.replaceAll("_", " ");
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    decoded = withoutQuery.replaceAll("_", " ");
  }
  return ws(decoded);
}

export function normalizeEntityNameFromWikiHref(value: string | null | undefined): string {
  const title = extractWikiTitleFromHref(value);
  if (!title) return "";
  if (title.includes(":")) return "";
  if (!/[A-Za-z0-9]/.test(title)) return "";
  return normalizeCrawlerEntityValue(title);
}

export function collectNormalizedEntityNamesFromLinks(
  $: cheerio.CheerioAPI,
  scope: cheerio.Cheerio<AnyNode>,
): string[] {
  const deduped = new Map<string, string>();

  scope.find("a[href^='/wiki/']").each((_, el) => {
    const linkText = ws($(el).text());
    if (linkText && !/[A-Za-z0-9]/.test(linkText)) return;

    const normalizedName = normalizeEntityNameFromWikiHref($(el).attr("href"));
    if (!normalizedName) return;
    const key = normalizedName.toLowerCase();
    if (!deduped.has(key)) deduped.set(key, normalizedName);
  });

  return Array.from(deduped.values());
}

export function extractPrimaryEntityNameFromListItem($: cheerio.CheerioAPI, li: AnyNode): string {
  const item = $(li).clone();
  item.find("ul, ol").remove();
  const eligibleLinks = item.find("a[href^='/wiki/']");
  if (!eligibleLinks.length) return "";

  const textPreferred = eligibleLinks.filter((_, el) => /[A-Za-z0-9]/.test(ws($(el).text()))).first();
  const primary = textPreferred.length ? textPreferred : eligibleLinks.first();
  return normalizeEntityNameFromWikiHref(primary.attr("href"));
}

export function normalizeHeader(s: string) {
  // "Writer(s)" => "writer", "Original Price" => "original price"
  return ws(s)
    .toLowerCase()
    .replaceAll("(s)", "") // writer(s) -> writer
    .replaceAll(/[:[\]]/g, "")
    .replaceAll(/\s+/g, " ")
    .trim();
}

export function normalizeLower(s: string) {
  return ws(s).toLowerCase();
}

export function normalizeIndividualType(type: string) {
  const normalized = normalizeHeader(type);
  if (normalized === "coverartist") return "ARTIST";
  if (normalized === "editorinchief") return "EDITOR";
  return normalized.replaceAll(/\s+/g, "").toUpperCase();
}

export function normalizeAppearanceType(typeRaw: string): string {
  const normalized = normalizeHeader(typeRaw).replace(/:$/, "");
  if (!normalized) return "CHARACTER";

  if (/(realit|dimension|timeline|multiverse|earth-\d+)/i.test(normalized)) return "REALITY";
  if (/(location|place|setting|city|country|planet|world|realm)/i.test(normalized)) return "LOCATION";
  if (/(item|object|artifact|weapon|device|accessor|iten)/i.test(normalized)) return "ITEM";
  if (/(vehicle|ship|aircraft|car|truck|train|jet|vechi)/i.test(normalized)) return "VEHICLE";
  if (/(race|species|peoples|races)/i.test(normalized)) return "RACE";
  if (/(organization|organisation|agency|corporation|guild|order|syndicate)/i.test(normalized))
    return "ORGANIZATION";
  if (/(group|team|allies|foes|villains|heroes|guests|crew|droids|robots)/i.test(normalized))
    return "GROUP";
  if (/(event|storyline|arc|saga)/i.test(normalized)) return "EVENT";
  if (/(animal|animals|beast|creature)/i.test(normalized)) return "ANIMAL";

  return "CHARACTER";
}

export function normalizeAppearanceRole(roleRaw: string): string | undefined {
  const normalized = normalizeHeader(roleRaw).replace(/:$/, "");
  if (!normalized) return undefined;

  if (/(featured|main)/i.test(normalized)) return "FEATURED";
  if (/(support)/i.test(normalized)) return "SUPPORTING";
  if (/(antagon|villain)/i.test(normalized)) return "ANTAGONIST";
  if (/(other)/i.test(normalized)) return "OTHER";
  return undefined;
}

export function normalizeWikiPageTitlePart(value: string) {
  return ws(
    value
      .replaceAll(/[\u00A0\u2007\u202F]/g, " ")
      .replaceAll(/[\u200B-\u200D\uFEFF]/g, "")
      .replaceAll(/[‘’`´]/g, "'")
      .replaceAll(/[“”]/g, '"')
      .replaceAll(/[‐‑–—]/g, "-"),
  );
}

export function toUnderscoreTitle(s: string) {
  return normalizeWikiPageTitlePart(s).replaceAll(" ", "_");
}

export function buildSeriesPageTitle(seriesTitle: string, volume: number) {
  return `${toUnderscoreTitle(seriesTitle)}_Vol_${volume}`;
}

export function buildIssuePageTitle(seriesTitle: string, volume: number, issueNumber: string) {
  return `${toUnderscoreTitle(seriesTitle)}_Vol_${volume}_${toUnderscoreTitle(issueNumber)}`;
}

export function parseIssuePageTitle(
  pageTitle: string,
): { seriesTitle: string; volume: number; issueNumber: string } | null {
  const raw = ws(pageTitle);
  const issuePageTitlePattern = /^(.*?)(?:_|\s)Vol(?:_|\s)(\d+)(?:_|\s)(.+)$/i;
  const match = issuePageTitlePattern.exec(raw);
  if (!match) return null;
  return {
    seriesTitle: ws(match[1].replaceAll("_", " ")),
    volume: Number(match[2]),
    issueNumber: ws(match[3].replaceAll("_", " ")),
  };
}

export function parseSeriesPageTitle(pageTitle: string): { seriesTitle: string; volume: number } | null {
  const raw = ws(pageTitle);
  const seriesPageTitlePattern = /^(.*?)(?:_|\s)Vol(?:_|\s)(\d+)$/i;
  const match = seriesPageTitlePattern.exec(raw);
  if (!match) return null;
  return {
    seriesTitle: ws(match[1].replaceAll("_", " ")),
    volume: Number(match[2]),
  };
}

export function normalizeTitleKey(value: string): string {
  return ws(value)
    .toLowerCase()
    .replaceAll("_", " ")
    .replaceAll(/[^a-z0-9]+/g, "");
}

export function trimWrappedQuotes(value: string) {
  let start = 0;
  let end = value.length;
  while (start < end && [`"`, "“", "”", "'"].includes(value[start] || "")) start += 1;
  while (end > start && [`"`, "“", "”", "'"].includes(value[end - 1] || "")) end -= 1;
  return value.slice(start, end);
}

export function normalizeDelimitedAnd(value: string, delimiter: string) {
  return value.split(delimiter).map((part) => ws(part)).join(" and ");
}

export function stripTrailingFormatSuffix(value: string) {
  const suffixes = [" HC", " TPB", " SC", " GN", " OGN"];
  const upper = value.toUpperCase();
  for (const suffix of suffixes) {
    if (upper.endsWith(suffix)) {
      return value.slice(0, -suffix.length).trimEnd();
    }
  }
  return value;
}

export function canonicalSeriesTitle(value: string): string {
  const normalized = stripTrailingFormatSuffix(
    normalizeDelimitedAnd(normalizeDelimitedAnd(ws(value).replaceAll("_", " "), "/"), "&"),
  );
  if (normalizeTitleKey(normalized) === "marvelpointone") return "Point One";
  if (normalizeTitleKey(normalized) === "allnewalldifferentmarvelpointone") {
    return "All-New, All-Different Point One";
  }
  if (normalizeTitleKey(normalized) === "marvelcomicssuperspecial") return "Marvel Super Special";
  return normalized;
}

export function normalizeWikiTitleForComparison(value: string): string {
  let decoded = value;
  if (decoded.includes("%")) {
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      // keep raw string if percent-encoding is malformed
    }
  }
  return ws(decoded.replaceAll("_", " "))
    .replace(/\s*\/\s*/g, "/")
    .replace(/[’‘]/g, "'")
    .replace(/[–—]/g, "-")
    .toLowerCase();
}

export function normalizeLooseWikiTitleForComparison(value: string): string {
  return normalizeTitleKey(value);
}

export function normalizeIssueNumberKey(value: string): string {
  const stripTrailingColonSuffix = (input: string) => {
    const colonIndex = input.indexOf(":");
    if (colonIndex < 0) return input;
    const prefix = input.slice(0, colonIndex).trim();
    const suffix = input.slice(colonIndex + 1).trim();
    const isDescriptiveTitle = /[a-zA-Z]{3,}/.test(suffix);
    if (isDescriptiveTitle) {
      return input;
    }
    return /^\d+[a-z.]*$/i.test(prefix) ? prefix : input;
  };

  const normalized = ws(stripTrailingColonSuffix(value))
    .toLowerCase()
    .replaceAll("_", " ")
    .replaceAll("a.i.", "ai")
    .replaceAll(/\s+/g, "");
  return normalized;
}

export function escapeRegExp(value: string): string {
  return value.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

export function extractContainedIssueStoryTitleFromCaption(
  $: cheerio.CheerioAPI,
  caption: cheerio.Cheerio<AnyNode>,
): string {
  if (!caption.length) return "";

  const lastLink = caption.find("a[href^='/wiki/']").last();
  if (!lastLink.length) return "";

  const fragments: string[] = [];
  let node = (lastLink.get(0) as AnyNode | null)?.nextSibling || null;
  while (node) {
    const text = ws($(node).text());
    if (text) fragments.push(text);
    node = (node as AnyNode).nextSibling || null;
  }

  const trailingText = ws(trimWrappedQuotes(fragments.join(" ")));
  if (trailingText) return trailingText;

  const captionText = ws(caption.text());
  return captionText;
}

export function matchesResolvedPageTitleCandidate(requestedPageTitle: string, candidateTitle: string): boolean {
  if (
    normalizeWikiTitleForComparison(candidateTitle) ===
    normalizeWikiTitleForComparison(requestedPageTitle)
  ) {
    return true;
  }

  const requestedSeries = parseSeriesPageTitle(requestedPageTitle);
  const candidateSeries = parseSeriesPageTitle(candidateTitle);
  if (
    requestedSeries &&
    candidateSeries &&
    requestedSeries.volume === candidateSeries.volume &&
    normalizeLooseWikiTitleForComparison(requestedSeries.seriesTitle) ===
      normalizeLooseWikiTitleForComparison(candidateSeries.seriesTitle)
  ) {
    return true;
  }

  const requestedIssue = parseIssuePageTitle(requestedPageTitle);
  const candidateIssue = parseIssuePageTitle(candidateTitle);
  if (
    requestedIssue &&
    candidateIssue &&
    requestedIssue.volume === candidateIssue.volume &&
    normalizeIssueNumberKey(requestedIssue.issueNumber) === normalizeIssueNumberKey(candidateIssue.issueNumber) &&
    normalizeLooseWikiTitleForComparison(requestedIssue.seriesTitle) ===
      normalizeLooseWikiTitleForComparison(candidateIssue.seriesTitle)
  ) {
    return true;
  }

  return false;
}

export function addUniqueIndividual(out: CrawledIndividual[], name: string, type: string) {
  const normalizedName = normalizeCrawlerEntityValue(name);
  if (!normalizedName) return;
  const normalizedType = normalizeIndividualType(type);
  const k = `${normalizedType}::${normalizedName}`.toLowerCase();
  if (!out.some((i) => `${i.type}::${i.name}`.toLowerCase() === k)) {
    out.push({ name: normalizedName, type: normalizedType });
  }
}

export function addUniqueAppearance(out: CrawledAppearance[], a: CrawledAppearance) {
  const name = normalizeCrawlerEntityValue(a.name);
  if (!name || name.length > APPEARANCE_NAME_MAX_LENGTH) return;
  const normalizedType = normalizeAppearanceType(a.type);
  if (normalizedType === "REALITY") return;
  const candidate: CrawledAppearance = {
    ...a,
    name,
    type: normalizedType,
    role: normalizedType === "CHARACTER" && a.role ? normalizeAppearanceRole(a.role) : undefined,
  };
  const k = `${candidate.type}::${candidate.role || ""}::${candidate.name}`.toLowerCase();
  if (!out.some((x) => `${x.type}::${x.role || ""}::${x.name}`.toLowerCase() === k)) {
    out.push(candidate);
  }
}

export function readTrailingParenthetical(value: string) {
  const trimmed = value.trimEnd();
  if (!trimmed.endsWith(")")) return null;

  let depth = 0;
  for (let index = trimmed.length - 1; index >= 0; index -= 1) {
    const char = trimmed[index];
    if (char === ")") depth += 1;
    if (char === "(") {
      depth -= 1;
      if (depth === 0) {
        return {
          head: trimmed.slice(0, index).trimEnd(),
          content: trimmed.slice(index + 1, -1).trim(),
        };
      }
    }
  }

  return null;
}

export function cleanAppearanceName(raw: string): string {
  let value = ws(raw.replaceAll(/[⏴⏵]/g, " "));

  const removableSuffixes = new Set([
    "joins",
    "leaves",
    "mentioned",
    "referenced",
    "invoked",
    "illusion",
    "illusion and recap",
    "drawing in illusion and appears in recap",
    "behind the scenes in recap",
    "main story and recap",
    "main story and flashback",
    "main story and behind the scenes in flashback",
    "only in recap",
    "appears in recap",
    "only on screen as a static image or video record",
    "on-screen in flashback",
    "appears as a statue in recap",
    "impersonates moon knight on-screen in illusion in main story",
    "in thor's thoughts only",
    "first appearance",
    "only appearance",
    "appears in flashback",
    "only in flashback",
    "only in flashback unnamed",
    "see chronology",
    "mentioned in narration or thoughts",
    "appears on screen",
    "photo",
    "cameo",
    "name revealed",
    "voice only",
    "revealed to be alive",
    "resurrection",
    "death",
    "death of several",
    "death of multiple",
    "corpse skeleton or other remains",
    "topical reference",
    "origin revealed",
    "deceased",
    "destroyed",
    "destruction",
    "apparent death",
    "apparent destruction",
    "temporarily enthralled by the countess",
    "enthralled by the countess",
    "freed from the countess thrall",
    "freed from the countess' thrall",
    "as a hologram",
    "as a hologram death",
    "as a hologram destruction",
    "grave only",
    "last appearance",
    "first full appearance",
    "unnamed",
  ]);
  while (true) {
    const trailingParenthetical = readTrailingParenthetical(value);
    if (!trailingParenthetical) break;
    const normalized = normalizeHeader(trailingParenthetical.content);
    if (!removableSuffixes.has(normalized)) break;
    value = ws(trailingParenthetical.head);
  }

  value = ws(
    value.replaceAll(/\(([^()]+)\)/g, (full, inner) => {
      const normalized = normalizeHeader(inner);
      for (const suffix of removableSuffixes) {
        if (normalized.includes(suffix)) return "";
      }
      const contextualKeywords = [
        "reference",
        "recap",
        "flashback",
        "illusion",
        "on screen",
        "on-screen",
        "behind the scenes",
        "appears as",
        "appears in",
        "impersonates",
        "statue",
        "drawing",
        "photo",
        "cameo",
        "death",
        "destruction",
        "last appearance",
        "first full appearance",
        "name revealed",
        "voice only",
        "revealed to be alive",
        "resurrection",
        "enthralled",
        "freed from",
        "hologram",
        "grave only",
      ];
      if (contextualKeywords.some((keyword) => normalized.includes(keyword))) return "";
      return full;
    }),
  );

  return value;
}

export function parsePrice(raw: string | null): { price: number; currency: string } {
  if (!raw) return { price: 0, currency: "" };
  const symbolPricePattern = /([€$£])\s*(\d+(?:\.\d+)?)/;
  const symbolMatch = symbolPricePattern.exec(raw);
  if (symbolMatch) {
    const currencyBySymbol: Record<string, string> = {
      "$": "USD",
      "€": "EUR",
      "£": "GBP",
    };
    return {
      currency: currencyBySymbol[symbolMatch[1]] || "",
      price: Number(symbolMatch[2]),
    };
  }

  const currencyCodePattern = /\b([A-Z]{3})\b\s*(\d+(?:\.\d+)?)/i;
  const codeMatch = currencyCodePattern.exec(raw);
  if (codeMatch) {
    return { currency: codeMatch[1].toUpperCase(), price: Number(codeMatch[2]) };
  }

  return { price: 0, currency: "" };
}

export function formatReleaseDate(raw: string | null): string {
  const value = ws(raw || "");
  if (!value) return "";

  const isoDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/;
  const isoMatch = isoDatePattern.exec(value);
  if (isoMatch) return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;

  const monthDatePattern = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/;
  const monthMatch = monthDatePattern.exec(value);
  if (monthMatch) {
    const monthByName: Record<string, string> = {
      january: "01",
      february: "02",
      march: "03",
      april: "04",
      may: "05",
      june: "06",
      july: "07",
      august: "08",
      september: "09",
      october: "10",
      november: "11",
      december: "12",
    };
    const month = monthByName[monthMatch[1].toLowerCase()];
    if (month) {
      return `${monthMatch[2].padStart(2, "0")}.${month}.${monthMatch[3]}`;
    }
  }

  return value;
}

export function normalizeLegacyNumber(raw: string | null): string | null {
  const value = ws(raw || "").replace(/^LGY:\s*/i, "");
  if (!value) return null;

  const hashNumberPattern = /#\s*([A-Za-z0-9./-]+)/;
  const hashMatch = hashNumberPattern.exec(value);
  if (hashMatch) return ws(hashMatch[1]);

  const directNumberPattern = /^([A-Za-z0-9./-]+)$/;
  const directMatch = directNumberPattern.exec(value);
  if (directMatch) return ws(directMatch[1]);

  return null;
}

export function parseYearRange(raw: string | null): { startyear: number; endyear: number } {
  if (!raw) return { startyear: 0, endyear: 0 };
  const years = raw.match(/\d{4}/g) || [];
  if (years.length === 0) return { startyear: 0, endyear: 0 };
  if (years.length === 1) {
    const year = Number(years[0]);
    return { startyear: year, endyear: year };
  }
  return { startyear: Number(years[0]), endyear: Number(years.at(-1)) };
}

/* =====================================
 * H3 blocks (Issue Details etc.)
 * ===================================== */

export function h3BlockValueText($: cheerio.CheerioAPI, headerWanted: string): string | null {
  const want = normalizeHeader(headerWanted);

  const h3 = $("h3")
    .filter((_, el) => normalizeHeader($(el).text()) === want)
    .first();

  if (!h3.length) return null;

  const chunk = h3.nextUntil("h3, h2");
  const txt = ws(chunk.text());
  return txt || null;
}

export function h3BlockLinksText($: cheerio.CheerioAPI, headerWanted: string): string[] {
  const want = normalizeHeader(headerWanted);

  const h3 = $("h3")
    .filter((_, el) => normalizeHeader($(el).text()) === want)
    .first();

  if (!h3.length) return [];

  const chunk = h3.nextUntil("h3, h2");
  return collectNormalizedEntityNamesFromLinks($, chunk);
}

/* =====================================
 * Portable infobox (fallback)
 * ===================================== */

export function infoboxRows($: cheerio.CheerioAPI) {
  return $(".portable-infobox .pi-data").toArray();
}

export function infoboxValueText($: cheerio.CheerioAPI, label: string): string | null {
  const want = normalizeHeader(label);
  for (const el of infoboxRows($)) {
    const lbl = normalizeHeader($(el).find(".pi-data-label").text());
    if (lbl === want) {
      const val = ws($(el).find(".pi-data-value").text());
      return val || null;
    }
  }
  return null;
}

export function normalizeImageUrl(raw: unknown): string {
  return ws(typeof raw === "string" ? raw : "")
    .replace(/\/revision\/latest(?:\/scale-to-width-down\/\d+)?(?:\?cb=[^#]+)?$/i, "")
    .replace(/\?cb=[^#]+$/i, "");
}

export function infoboxTopImageUrl($: cheerio.CheerioAPI): string | null {
  const img = $(".portable-infobox figure.pi-item.pi-image img").first();
  const src = img.attr("src") || img.attr("data-src");
  return src ? normalizeImageUrl(src) : null;
}

export function infoboxTopImageFileTitle($: cheerio.CheerioAPI): string | null {
  const imageLink = $(".portable-infobox figure.pi-item.pi-image a")
    .filter((_, el) => isWikiHref($(el).attr("href")))
    .first();
  const href = normalizeWikiHref(imageLink.attr("href")).replace(/^\/wiki\//, "");
  if (/^File:/i.test(href)) return href;
  if (/\.(jpg|jpeg|png|gif|webp|svg)$/i.test(href)) return `File:${href.replace(/^File:/i, "")}`;

  const image = $(".portable-infobox figure.pi-item.pi-image img").first();
  const imageDataName = image.attr("data-image-name");
  const imageDataKey = image.attr("data-image-key");
  const imageName = ws(
    (typeof imageDataName === "string" ? imageDataName : imageDataKey || "").replace(/^File:/i, ""),
  );
  return imageName ? `File:${imageName}` : null;
}

export function inlineLabelValueText($: cheerio.CheerioAPI, label: string): string | null {
  const want = normalizeHeader(label);

  const labelSpan = $("span")
    .filter((_, el) => normalizeHeader($(el).text()) === want)
    .first();

  if (!labelSpan.length) return null;
  const container = labelSpan.parent();
  if (!container.length) return null;

  const linkValues = Array.from(
    new Set(
      container
        .find("a[href^='/wiki/']")
        .map((_, el) => ws($(el).text()))
        .get()
        .filter(Boolean),
    ),
  );
  if (linkValues.length > 0) return linkValues.join(", ");

  const clone = container.clone();
  clone.find("span").first().remove();
  const value = ws(clone.text());
  return value || null;
}

export function parseLegacyNumber($: cheerio.CheerioAPI): string | null {
  const fromLabels =
    normalizeLegacyNumber(h3BlockValueText($, "LGY")) ??
    normalizeLegacyNumber(h3BlockValueText($, "Legacy Number")) ??
    normalizeLegacyNumber(infoboxValueText($, "LGY")) ??
    normalizeLegacyNumber(infoboxValueText($, "Legacy Number")) ??
    normalizeLegacyNumber(inlineLabelValueText($, "LGY")) ??
    normalizeLegacyNumber(inlineLabelValueText($, "Legacy Number"));

  if (fromLabels) return fromLabels;

  const fallback = $("span, div, p, li, td")
    .map((_, el) => ws($(el).text()))
    .get()
    .find((text) => /^LGY:\s*.+/i.test(text));

  return normalizeLegacyNumber(fallback || null);
}

/* ======================
 * Stories / credits logic
 * ====================== */

export type StoryKey = {
  number: number;
  headingText: string; // e.g. 1. "Foo" OR 1st story
  title: string;
  h2El: Element;
};

export function cleanStoryTitle(raw: string): string {
  let value = ws(raw);
  while (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("“") && value.endsWith("”"))
  ) {
    value = ws(value.slice(1, -1));
  }
  const quotedTitlePattern = /^["“](.+?)["”]([\s•(].*)?$/;
  const quotedWithSuffix = quotedTitlePattern.exec(value);
  if (quotedWithSuffix) {
    value = ws(`${quotedWithSuffix[1]}${quotedWithSuffix[2] || ""}`);
  }
  if (value.length > STORY_TITLE_MAX_LENGTH) {
    value = value.slice(0, STORY_TITLE_MAX_LENGTH).trim();
  }
  return value;
}

export function findStories($: cheerio.CheerioAPI): StoryKey[] {
  const out: StoryKey[] = [];

  $("h2").each((_, el) => {
    const t = ws($(el).text());

    // A) 1. "Story Title"
    const numberedTitlePattern = /^(\d+)\.\s*["“](.+?)["”]\s*$/;
    const mA = numberedTitlePattern.exec(t);
    if (mA) {
      out.push({ number: Number(mA[1]), headingText: t, title: cleanStoryTitle(mA[2]), h2El: el });
      return;
    }

    // B) 1st story / 2nd story / ... or 1st profile / 2nd profile / ...
    const ordinalStoryPattern = /^(\d+)(st|nd|rd|th)\s+(story|profile)$/i;
    const mB = ordinalStoryPattern.exec(t);
    if (mB) {
      out.push({ number: Number(mB[1]), headingText: t, title: cleanStoryTitle(t), h2El: el });
    }
  });

  out.sort((a, b) => a.number - b.number);
  return out;
}

export function nextUntilH2Nodes(startEl: Element): AnyNode[] {
  const nodes: AnyNode[] = [];
  let cur: AnyNode | null = startEl.nextSibling;
  while (cur) {
    if ("name" in cur && cur.name === "h2") break;
    nodes.push(cur);
    cur = cur.nextSibling;
  }
  return nodes;
}

export function parseStoryIndividualsFromBlock(htmlFragment: string): CrawledIndividual[] {
  const $$ = cheerio.load(`<root>${htmlFragment}</root>`);
  const individuals: CrawledIndividual[] = [];

  const capture = (needleHeader: string, type: string) => {
    const want = normalizeHeader(needleHeader);

    const h = $$("h3")
      .filter((_, el) => normalizeHeader($$(el).text()).includes(want))
      .first();
    if (!h.length) return;

    const chunk = h.nextUntil("h3, h2");
    const linkNames = collectNormalizedEntityNamesFromLinks($$, chunk);

    if (linkNames.length > 0) {
      for (const name of linkNames) addUniqueIndividual(individuals, name, type);
    }
  };

  capture("Writer", "writer");
  capture("Penciler", "penciler");
  capture("Inker", "inker");
  capture("Colorist", "colorist");
  capture("Letterer", "letterer");
  capture("Editor", "editor");

  return individuals;
}

export function parseStoryReprintOfFromBlock(htmlFragment: string): CrawledStoryReference | undefined {
  const $$ = cheerio.load(`<root>${htmlFragment}</root>`);
  const reprintNode = $$("[data-source^='ReprintOf']").first();
  if (!reprintNode.length) return undefined;

  const text = ws(reprintNode.text());
  const reprintStoryPattern = /Reprint of the\s+(\d+)(st|nd|rd|th)\s+story\s+from/i;
  const storyMatch = reprintStoryPattern.exec(text);
  const anchor = reprintNode.find("a[href^='/wiki/']").first();
  const href = anchor.attr("href") || "";
  const pageTitle = ws(href.replace(/^\/wiki\//, ""));
  const parsedIssue = parseIssuePageTitle(pageTitle);
  if (!parsedIssue) return undefined;

  return {
    number: storyMatch ? Number(storyMatch[1]) : undefined,
    issue: {
      number: parsedIssue.issueNumber,
      series: {
        title: parsedIssue.seriesTitle,
        volume: parsedIssue.volume,
      },
    },
  };
}

/* =======================
 * Appearances per story
 * ======================= */

export function parseAppearancesForStory($: cheerio.CheerioAPI, story: StoryKey): CrawledAppearance[] {
  const storyLower = story.title.toLowerCase();
  let h2El: Element | null = null;

  $("h2").each((_, el) => {
    const t = ws($(el).text()).toLowerCase();
    if (!t.includes("appearing in")) return;

    if (t.includes(storyLower) || t.includes(story.headingText.toLowerCase())) {
      h2El = el;
    }
  });

  if (!h2El) return [];

  const nodes = nextUntilH2Nodes(h2El);
  const $$ = cheerio.load(`<root>${nodes.map((n) => $.html(n)).join("")}</root>`);
  const out: CrawledAppearance[] = [];

  const normalizeAppearanceCategory = (lbl: string): { type: string; role?: string } => {
    const type = normalizeAppearanceType(lbl);
    const role = type === "CHARACTER" ? normalizeAppearanceRole(lbl) : undefined;
    return { type, role };
  };

  const extractListItemText = ($$: cheerio.CheerioAPI, li: AnyNode): string => {
    const linked = extractPrimaryEntityNameFromListItem($$, li);
    if (!linked) return "";
    return cleanAppearanceName(linked);
  };

  const collectAppearanceListItems = (
    $$: cheerio.CheerioAPI,
    list: cheerio.Cheerio<AnyNode>,
    category: { type: string; role?: string },
  ) => {
    list.children("li").each((__, li) => {
      const nestedLists = $$(li).children("ul, ol");
      if (nestedLists.length > 0) {
        nestedLists.each((___, nested) => {
          collectAppearanceListItems($$, $$(nested), category);
        });
        return;
      }

      const name = extractListItemText($$, li);
      if (!name) return;
      addUniqueAppearance(out, { name, type: category.type, role: category.role });
    });
  };

  $$("b, strong").each((_, el) => {
    const lbl = ws($$(el).text());
    if (!lbl) return;

    const ul = $$(el).parent().nextAll("ul,ol").first();
    if (!ul.length) return;

    const category = normalizeAppearanceCategory(lbl);
    collectAppearanceListItems($$, ul, category);
  });

  if (out.length === 0) {
    const firstList = $$("ul, ol").first();
    if (firstList.length) {
      collectAppearanceListItems($$, firstList, { type: "OTHER" });
    }
  }

  return out;
}

/* =========================
 * Issue-level individuals
 * ========================= */

export function parseIssueLevelIndividuals($: cheerio.CheerioAPI): CrawledIndividual[] {
  const out: CrawledIndividual[] = [];

  const artByLine = $("*")
    .filter((_, el) => ws($(el).text()).startsWith("Art by:"))
    .first();

  if (artByLine.length) {
    const linkNames = collectNormalizedEntityNamesFromLinks($, artByLine);
    for (const name of linkNames) addUniqueIndividual(out, name, "coverArtist");
  }

  for (const name of h3BlockLinksText($, "Editor-in-Chief"))
    addUniqueIndividual(out, name, "editorInChief");

  return out;
}

/* =======================
 * Arcs from "Part of ..."
 * ======================= */

function stripTrailingArcYearMetadata(value: string) {
  const trailingParenthetical = readTrailingParenthetical(value);
  if (!trailingParenthetical) return value;
  return /^(19|20)\d{2}$/.test(trailingParenthetical.content) ? trailingParenthetical.head : value;
}

function stripTrailingArcTypeMetadata(value: string) {
  const trailingParenthetical = readTrailingParenthetical(value);
  if (!trailingParenthetical) return value;
  const normalized = normalizeHeader(trailingParenthetical.content);
  return normalized === "event" || normalized === "storyline" || normalized === "arc"
    ? trailingParenthetical.head
    : value;
}

function isPartOfArcCandidate(label: string, value: string) {
  return (label === "part of" || /^part of the\b/i.test(value)) && /part of the/i.test(value) && value.length <= 320;
}

export function parseArcsFromPartOf($: cheerio.CheerioAPI): CrawledArc[] {
  const candidates = infoboxRows($)
    .map((el) => {
      const label = normalizeHeader($(el).find(".pi-data-label").text());
      const value = ws($(el).find(".pi-data-value").text());
      const valueNode = $(el).find(".pi-data-value").first();
      return { label, value, valueNode };
    })
    .filter(({ label, value }) => isPartOfArcCandidate(label, value));

  const arcs: CrawledArc[] = [];
  const stripTrailingArcMetadata = (value: string): string => {
    let cleaned = value;

    while (true) {
      const trailingParenthetical = readTrailingParenthetical(cleaned);
      if (!trailingParenthetical) break;

      const meta = normalizeHeader(trailingParenthetical.content);
      const hasArcMeta =
        /\bstory\s*arc\b/i.test(meta) ||
        /\bstoryline\b/i.test(meta) ||
        /\bevent\b/i.test(meta) ||
        /^arc$/i.test(meta);
      if (!hasArcMeta) break;

      cleaned = ws(trailingParenthetical.head);
    }

    return cleaned;
  };

  const addArc = (titleRaw: string, typeRaw?: string) => {
    const title = normalizeCrawlerEntityValue(
      trimWrappedQuotes(
        stripTrailingArcTypeMetadata(
          stripTrailingArcYearMetadata(
            titleRaw
              .replace(/^Part of the\s+/i, "")
              .replace(/\band\s*$/i, "")
              .replace(/\.$/, ""),
          ),
        ),
      ),
    );
    const normalizedTitle = stripTrailingArcMetadata(title);
    if (!normalizedTitle) return;
    if (/\bseries$/i.test(normalizedTitle)) return;
    if (arcs.some((arc) => normalizeLower(arc.title) === normalizeLower(normalizedTitle))) return;

    const normalizedType = normalizeHeader(typeRaw || "");
    const type = /\bevents?\b/i.test(normalizedType) ? "EVENT" : "STORYARC";

    arcs.push({ title: normalizedTitle, type });
  };

  const collectSegmentArcMatches = (html: string) => {
    const segments = html
      .split(/<br\s*\/?>/i)
      .map((segment) => ws(segment))
      .filter(Boolean);
    const matches: Array<{ title: string; type: string }> = [];

    for (const segment of segments) {
      const $$ = cheerio.load(`<root>${segment}</root>`);
      const root = $$("root");
      const segmentText = ws(root.text());
      if (!/part of the/i.test(segmentText)) continue;

      const segmentTypePattern = /\b(event|events|arc|arcs|storyline|storylines)\b/i;
      const segmentTypeMatch = segmentTypePattern.exec(segmentText);
      const segmentType = segmentTypeMatch ? segmentTypeMatch[1] : "";
      const linkedArcs = collectNormalizedEntityNamesFromLinks($$, root);
      linkedArcs.forEach((title) => matches.push({ title, type: segmentType }));
    }

    return matches;
  };

  for (const candidate of candidates) {
    const html = candidate.valueNode.html() || "";
    if (!html) continue;
    collectSegmentArcMatches(html).forEach(({ title, type }) => addArc(title, type));
  }

  return arcs;
}

/* ====================
 * Variants / alt covers
 * ==================== */

export function buildVariantLabelFromFileTitle(pageTitle: string, fileTitle: string): string {
  const normalizedTitle = ws(fileTitle).replace(/^File:/i, "");
  const withoutExtension = normalizedTitle.replace(/\.(jpg|jpeg|png|gif|webp|svg)$/i, "");
  const suffix = ws(withoutExtension.replace(new RegExp(`^${escapeRegExp(pageTitle)}`), ""));
  return suffix.replace(/^[-_ ]+/, "");
}

export function normalizeFileTitleKey(value: string): string {
  return normalizeLower(ws(value || "").replace(/^File:/i, ""));
}

export function getFileTitleFromLink($: cheerio.CheerioAPI, link: cheerio.Cheerio<AnyNode>): string {
  const href = normalizeWikiHref(link.attr("href")).replace(/^\/wiki\//, "");
  if (/^File:/i.test(href)) return href;
  if (/\.(jpg|jpeg|png|gif|webp|svg)$/i.test(href)) return `File:${href.replace(/^File:/i, "")}`;

  const image = link.find("img").first();
  const imageDataName = image.attr("data-image-name");
  const imageDataKey = image.attr("data-image-key");
  const imageSourceName = typeof imageDataName === "string" ? imageDataName : imageDataKey || "";
  const imageName = ws(imageSourceName.replace(/^File:/i, ""));
  if (imageName) return `File:${imageName}`;

  const linkText = ws(link.text());
  if (/^Image:/i.test(linkText)) return linkText.replace(/^Image:/i, "File:");

  return "";
}

export function parseContainedIssuesFromGallery($: cheerio.CheerioAPI): CrawledIssueReference[] {
  const gallery = $("#gallery-1");
  if (!gallery.length) return [];

  const containedIssues: CrawledIssueReference[] = [];
  const seen = new Set<string>();

  gallery.find(".wikia-gallery-item").each((_, galleryItem) => {
    const links = $(galleryItem).find("a[href^='/wiki/']").toArray();
    const parsedIssue = links
      .map((link) => {
        const href = normalizeWikiHref($(link).attr("href"));
        if (!href.startsWith("/wiki/")) return null;
        const pageTitle = decodeURIComponent(href.replace(/^\/wiki\//, "").split("#")[0].split("?")[0]);
        if (/^File:/i.test(pageTitle)) return null;
        return parseIssuePageTitle(pageTitle);
      })
      .find((candidate) => candidate && candidate.volume > 0 && candidate.issueNumber);

    if (!parsedIssue) return;

    const caption = $(galleryItem)
      .find(".lightbox-caption, .thumbcaption, .gallerytext, .wikia-gallery-caption")
      .first();
    const storyTitle = extractContainedIssueStoryTitleFromCaption($, caption);

    const normalizedReference = {
      number: parsedIssue.issueNumber,
      storyTitle,
      series: {
        title: canonicalSeriesTitle(parsedIssue.seriesTitle),
        volume: parsedIssue.volume,
      },
    };
    const key = `${normalizeLower(normalizedReference.series.title)}::${normalizedReference.series.volume}::${normalizeIssueNumberKey(normalizedReference.number)}`;
    if (seen.has(key)) return;
    seen.add(key);
    containedIssues.push(normalizedReference);
  });

  return containedIssues;
}

function isExcludedVariantValue(value: string): boolean {
  const normalized = normalizeLower(value).replaceAll(/[_-]+/g, " ");
  if (/\btextless\b/.test(normalized) || /\bvirgin\b/.test(normalized) || /\bvirigin\b/.test(normalized)) {
    return true;
  }
  const compact = normalized.replaceAll(/[^a-z0-9]+/g, "");
  return compact.includes("textless") || compact.includes("virgin") || compact.includes("virigin");
}

export function shouldExcludeVariant(fileTitle: string, variantLabel: string): boolean {
  return isExcludedVariantValue(fileTitle) || isExcludedVariantValue(variantLabel);
}

function stripArtBySuffix(value: string) {
  const lower = value.toLowerCase();
  const artByIndex = lower.indexOf("art by:");
  if (artByIndex < 0) return value;

  let cutIndex = artByIndex;
  while (cutIndex > 0 && /\s|\(/.test(value[cutIndex - 1] || "")) cutIndex -= 1;
  return value.slice(0, cutIndex);
}

function stripVariantTail(value: string) {
  return value.toLowerCase().endsWith(" variant") ? value.slice(0, -8) : value;
}

export function cleanVariantLabel(raw: string): string {
  const value = ws(raw.replace(/^\d+\s*-\s*/i, ""));
  if (!value) return "";
  return ws(stripVariantTail(stripArtBySuffix(value)));
}

function isPlaceholderArtistName(value: string): boolean {
  const normalized = normalizeLower(value);
  return (
    normalized === "" ||
    normalized === "uncredited" ||
    normalized === "not yet listed" ||
    normalized === "cover artist credit needed"
  );
}

function extractArtistsFromVariantTabContent(
  $: cheerio.CheerioAPI,
  content: cheerio.Cheerio<AnyNode>,
): string[] {
  const linkedArtists = collectNormalizedEntityNamesFromLinks($, content.find("figcaption, .pi-caption")).filter(
    (name) => !isPlaceholderArtistName(name),
  );
  if (linkedArtists.length > 0) return linkedArtists;
  return [];
}

export function extractVariantEntriesFromWdsTabber(
  $: cheerio.CheerioAPI,
): Array<{ fileTitle: string; artists: string[]; variant: string }> {
  const tabber = $("section.wds-tabber, .wds-tabber")
    .filter((_, el) => $(el).find(".pi-item .pi-image").length > 0)
    .first();

  if (!tabber.length) return [];

  const tabContents = tabber.find(".wds-tab__content").toArray();
  if (tabContents.length === 0) return [];

  const galleryIndex = tabContents.findIndex((content) => $(content).find(".wikia-gallery-item").length > 0);
  if (galleryIndex < 0) return [];

  const labelsByFileTitle = new Map<string, string>();
  $(tabContents[galleryIndex])
    .find(".wikia-gallery-item")
    .each((_, galleryItem) => {
      const item = $(galleryItem);
      const image = item.find("img[data-image-name], img").first();
      const imageDataName = image.attr("data-image-name");
      const imageDataKey = image.attr("data-image-key");
      const imageName = ws(
        (typeof imageDataName === "string" ? imageDataName : imageDataKey || "").replace(/^File:/i, ""),
      );
      const fileLink = item.find("a").first();
      const fileTitle = imageName ? `File:${imageName}` : getFileTitleFromLink($, fileLink);
      if (!fileTitle) return;

      const variant = cleanVariantLabel(
        item.find(".lightbox-caption").first().text() ||
          image.attr("data-caption") ||
          image.attr("alt") ||
          fileLink.attr("title") ||
          "",
      );
      if (!variant || normalizeLower(variant) === "all") return;
      labelsByFileTitle.set(normalizeFileTitleKey(fileTitle), variant);
    });

  const entriesWithArtists = tabContents
    .slice(galleryIndex + 1)
    .map((content) => {
      const figure = $(content).find("figure.pi-image, .pi-item.pi-image").first();
      const fileLink = figure.find("a").first();
      const image = figure.find("img").first();
      const imageDataName = image.attr("data-image-name");
      const imageDataKey = image.attr("data-image-key");
      const imageName = ws(
        (typeof imageDataName === "string" ? imageDataName : imageDataKey || "").replace(/^File:/i, ""),
      );
      const fileTitle = imageName ? `File:${imageName}` : getFileTitleFromLink($, fileLink);
      const variant = cleanVariantLabel(
        labelsByFileTitle.get(normalizeFileTitleKey(fileTitle)) ||
          image.attr("alt") ||
          fileLink.attr("title") ||
          "",
      );
      const artists = extractArtistsFromVariantTabContent($, $(content));
      return {
        fileTitle,
        variant,
        artists,
      };
    })
    .filter((entry) => entry.fileTitle && entry.variant && normalizeLower(entry.variant) !== "all");

  const seen = new Set<string>();
  return entriesWithArtists.filter((entry) => {
    if (shouldExcludeVariant(entry.fileTitle, entry.variant)) return false;
    const key = `${normalizeFileTitleKey(entry.fileTitle)}::${normalizeLower(entry.variant)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
