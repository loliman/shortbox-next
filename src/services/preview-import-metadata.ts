import type { PreviewImportDraft } from "../types/preview-import";
import { parseStoryReferences } from "./story-reference-parser";

export const PRODUCT_CODE_PATTERN =
  /(?<=\b|[a-z]|\d{4})([A-Z][A-Z0-9]{3,}\d{3,}(?:CV\d*|V\d*|OEX|[A-Z])?)(?=\b|[^A-Za-z0-9]|$)/;
export const DATE_PATTERN = /\b(\d{2}\.\d{2}\.\d{4})\b/;
export const PRICE_PATTERN = /€\s*(\d+(?:,\d{1,2})?|-?\d+)(?:,?-)?/;
export const KNOWN_FORMATS = [
  "Heft",
  "Mini Heft",
  "Magazin",
  "Prestige",
  "Softcover",
  "Hardcover",
  "Taschenbuch",
  "Album",
  "Album Hardcover",
] as const;
const TITLE_ACRONYMS = new Set([
  "DC",
  "HC",
  "SC",
  "XL",
  "JLA",
  "JSA",
  "JLI",
  "MCU",
  "USA",
  "TV",
  "ID",
  "II",
  "III",
  "IV",
  "VI",
  "VII",
  "VIII",
  "IX",
  "S.H.I.E.L.D.",
  "A.I.M.",
  "U.S.A.",
]);
export const PAGE_BREAK_TOKEN = "__PAGE_BREAK__";
export const ISSUE_NUMBER_PATTERN = /^Nr\.\s*(\d+[A-Z]?)$/i;
export const TITLE_LETTER_PATTERN = /[^A-Za-zÄÖÜäöüß]/g;
export const TITLE_UPPERCASE_PATTERN = /[^A-ZÄÖÜ]/g;

export function readTextValue(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value).trim();
  return "";
}

export function escapeRegExp(value: string) {
  return value.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

function createPseudoRandomToken() {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const values = crypto.getRandomValues(new Uint32Array(2));
    return Array.from(values, (value) => value.toString(36)).join("");
  }

  return `${Date.now().toString(36)}-fallback`;
}

export function createId(prefix: string) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${createPseudoRandomToken()}`;
}

export function ensureFieldItemClientId<T extends Record<string, unknown>>(item: T): T & { uuid?: string } {
  if (item.id || item._id || item.uuid) return item;

  return {
    ...item,
    uuid: createId("story"),
  };
}

export function createEmptyIssueValues(): PreviewImportDraft["values"] {
  return {
    title: "",
    series: {
      title: "",
      volume: 0,
      publisher: {
        name: "",
        us: false,
      },
    },
    number: "",
    variant: "",
    cover: "",
    format: KNOWN_FORMATS[0],
    limitation: "",
    pages: 0,
    releasedate: "1900-01-01",
    price: "0",
    currency: "EUR",
    individuals: [],
    addinfo: "",
    comicguideid: 0,
    isbn: "",
    arcs: [],
    stories: [],
    bundleItems: [],
    copyBatch: {
      enabled: false,
      count: 1,
      prefix: "",
    },
  };
}

export function normalizeDashPunctuation(value: string) {
  return value.replaceAll(/[–—−]/g, "-");
}

export function normalizeLooseSearchValue(value: string) {
  return normalizeDashPunctuation(value)
    .toLocaleLowerCase("de-DE")
    .replaceAll(/[’'`]/g, "")
    .replaceAll(/[^a-z0-9äöüß]+/g, " ")
    .trim();
}

export function normalizeTitle(value: string) {
  let normalized = value
    .replaceAll(/([a-zäöüß])-\s+([A-ZÄÖÜ])/g, "$1 $2")
    .replaceAll(/\s+/g, " ")
    .trim();
  if (!normalized) return "";

  if (looksMostlyUppercase(normalized)) {
    normalized = normalized
      .split(/\s+/)
      .map((word) => toTitleCaseWord(word))
      .join(" ");
  }

  return normalized;
}

export function normalizeDisplayTitle(value: string) {
  const normalized = normalizeTitle(value);
  if (!normalized) return "";

  const collapsed = collapseDuplicatedTitlePhrase(normalized);
  return fixRomanNumerals(collapsed);
}

export function fixRomanNumerals(value: string): string {
  return value
    .replace(/\bIi\b/g, "II")
    .replace(/\bIii\b/g, "III")
    .replace(/\bIv\b/g, "IV")
    .replace(/\bVi\b/g, "VI")
    .replace(/\bVii\b/g, "VII")
    .replace(/\bViii\b/g, "VIII")
    .replace(/\bIx\b/g, "IX");
}

export function collapseDuplicatedTitlePhrase(value: string) {
  const tokens = value.split(/\s+/).filter(Boolean);
  if (tokens.length < 2 || tokens.length % 2 !== 0) return value;

  const half = tokens.length / 2;
  const left = tokens.slice(0, half);
  const right = tokens.slice(half);
  const allMatch = left.every((token, index) => {
    const rToken = right[index];
    if (!rToken) return false;
    if (half === 1) {
      const cleanL = token.toLowerCase().replaceAll(/[^a-z0-9äöüß]/g, "");
      const cleanR = rToken.toLowerCase().replaceAll(/[^a-z0-9äöüß]/g, "");
      return cleanL && cleanL === cleanR;
    }
    return areSimilarTitleTokens(token, rToken);
  });

  if (!allMatch) {
    return value;
  }

  return left.join(" ");
}

export function areSimilarTitleTokens(left: string, right: string) {
  const cleanLeft = left.toLocaleLowerCase("de-DE").replaceAll(/[^a-z0-9äöüß]/g, "");
  const cleanRight = right.toLocaleLowerCase("de-DE").replaceAll(/[^a-z0-9äöüß]/g, "");
  if (!cleanLeft || !cleanRight) return false;
  if (cleanLeft === cleanRight) return true;
  if (
    Math.min(cleanLeft.length, cleanRight.length) >= 3 &&
    (cleanLeft.includes(cleanRight) || cleanRight.includes(cleanLeft))
  ) {
    return true;
  }
  if (cleanLeft.length >= 5 && cleanRight.length >= 5) {
    if (cleanLeft.slice(-5) === cleanRight.slice(-5)) return true;
    if (cleanLeft.slice(0, 5) === cleanRight.slice(0, 5)) return true;
  }

  return false;
}

function looksMostlyUppercase(value: string) {
  const letters = value.replaceAll(/[^A-Za-zÄÖÜäöüß]/g, "");
  if (letters.length < 3) return false;

  const upperLetters = letters.replaceAll(/[^A-ZÄÖÜ]/g, "").length;
  return upperLetters / letters.length > 0.6;
}

function toTitleCaseWord(word: string) {
  const hyphenParts = word.split("-");
  return hyphenParts.map((part) => toTitleCasePart(part)).join("-");
}

function isTitleCharacter(char: string | undefined) {
  if (!char) return false;
  return /[A-Za-zÄÖÜäöüß]/.test(char);
}

function readLeadingNonTitleCharacters(value: string) {
  let index = 0;
  while (index < value.length && !isTitleCharacter(value[index])) {
    index += 1;
  }
  return value.slice(0, index);
}

function readTrailingNonTitleCharacters(value: string) {
  let index = value.length - 1;
  while (index >= 0 && !isTitleCharacter(value[index])) {
    index -= 1;
  }
  return value.slice(index + 1);
}

function toTitleCasePart(part: string): string {
  const trimmed = part;
  if (!trimmed) return "";
  if (trimmed.includes("/")) {
    return trimmed.split("/").map(toTitleCasePart).join("/");
  }
  const prefixMatch = readLeadingNonTitleCharacters(trimmed);
  const suffixMatch = readTrailingNonTitleCharacters(trimmed);
  const core = trimmed.slice(prefixMatch.length, trimmed.length - suffixMatch.length);
  if (!core) return trimmed;
  if (TITLE_ACRONYMS.has(core.toUpperCase())) {
    return `${prefixMatch}${core.toUpperCase()}${suffixMatch}`;
  }

  const apostropheSegments = core.split("'");
  const titleCasedCore = apostropheSegments
    .map((segment) => {
      if (!segment) return "";
      const lower = segment.toLocaleLowerCase("de-DE");
      return `${lower.charAt(0).toLocaleUpperCase("de-DE")}${lower.slice(1)}`;
    })
    .join("'");

  return `${prefixMatch}${titleCasedCore}${suffixMatch}`;
}

export function cleanTitleRest(value: string): string {
  if (!value) return "";
  let cleaned = value;
  cleaned = cleaned.replace(
    /\s*[-–—]?\s*(?:Finalausgabe|Abschlussband|Ausgabe|Variant-Cover|Cover folgt|Folgt|Neuausgabe|Neuauflage|Sonderausgabe|Neu|E-Manga)\b[!?.]*/gi,
    "",
  );
  // Strip stray leading short-date or order-code prefixes from PDF layout blocks (e.g. "22.12. ", "Ddcko003v2 ")
  cleaned = cleaned.replace(/^(?:[A-Z]{3,}[A-Z0-9]*\d{3,}[A-Z0-9]*\s+|\d{2}\.\d{2}\.\s+)+/i, "");
  cleaned = cleaned.replace(/^\s*[:\-–—,\s]+\s*/, "").replace(/\s*[:\-–—,\s]+$/, "");
  cleaned = cleaned.replace(/\b([A-Za-z0-9ÄÖÜäöüß\s–—\-]{4,}?)\s+\1$/i, "$1");
  return cleaned.trim();
}

export function splitCollectionPrefixTitle(sourceTitle: string, parentheticalTitle: string, codeNumber?: string) {
  const match = /^(DC Must-Have|DC Events|Marvel Must-Have|Marvel Events):\s+(.+)$/i.exec(sourceTitle);
  if (match) {
    const normalizedCollectionTitle = normalizeDisplayTitle(match[2] ?? "");
    const trimmedCollectionTitle =
      normalizeDisplayTitle(normalizedCollectionTitle.replace(/\s+\d+[A-Za-z]?\s*$/i, "")) ||
      normalizedCollectionTitle;

    return {
      seriesTitle: normalizeTitle(match[1] ?? ""),
      number: codeNumber || "1",
      title: normalizeDisplayTitle([trimmedCollectionTitle, parentheticalTitle].filter(Boolean).join(" ")),
      deriveNumberFromIssueCode: true,
    };
  }

  const genericCollectionMatch =
    /^(.*\b(?:Collection|Chroniken|Origins|Klassiker|Must-Have|Events))\s*:\s+(.+)$/i.exec(sourceTitle);
  if (!genericCollectionMatch) return null;

  const rawTitle = genericCollectionMatch[2] ?? "";
  const cleanTitle = rawTitle.replace(new RegExp(String.raw`^(?:Band|Nr\.|No\.)\s*\d+\s*:\s*`, "i"), "").trim();

  return {
    seriesTitle: normalizeTitle(genericCollectionMatch[1] ?? ""),
    number: codeNumber || "1",
    title: normalizeDisplayTitle([cleanTitle, parentheticalTitle].filter(Boolean).join(" ")),
    deriveNumberFromIssueCode: true,
  };
}

function splitParentheticalTitleSuffix(sourceTitle: string) {
  const match = /^(.*\S)\s+\(([^()]+)\)$/.exec(sourceTitle);
  if (!match) {
    return {
      seriesTitle: sourceTitle,
      title: "",
    };
  }

  if (/^Von\s+\d+$/i.test(match[2] ?? "")) {
    return {
      seriesTitle: match[1] ?? sourceTitle,
      title: "",
    };
  }

  return {
    seriesTitle: match[1] ?? sourceTitle,
    title: normalizeTitle(match[2] ?? ""),
  };
}

function stripMiniSeriesCountMarker(value: string) {
  return value.replaceAll(/\s*\(Von\s+\d+\)\s*/gi, " ").replaceAll(/\s+/g, " ").trim();
}

function trimMergedEditionTail(value: string) {
  return value.replace(/(\((?:Deluxe Edition|Neuausgabe|Neuauflage|Sonderausgabe)\))\s+.+$/i, "$1");
}

function stripTrailingRepeatedTitleTail(value: string) {
  const repeatedLeadPattern = new RegExp(String.raw`^([^:]+):\s+(.+?)\s+\1\s*-\s+(.+)$`, "i");
  const repeatedLeadMatch = repeatedLeadPattern.exec(value);
  if (repeatedLeadMatch) {
    return trimMergedEditionTail(
      `${repeatedLeadMatch[1] ?? ""}: ${repeatedLeadMatch[2] ?? ""} ${repeatedLeadMatch[3] ?? ""}`.trim(),
    );
  }

  const duplicatedIssueMatch = /^(.*\S)\s+(\d+[A-Za-z]?)\s+(.+)\s+(\d+[A-Za-z]?)$/.exec(value);
  if (duplicatedIssueMatch && duplicatedIssueMatch[2] === duplicatedIssueMatch[4]) {
    const seriesTokens = (duplicatedIssueMatch[1] ?? "").split(/\s+/).filter(Boolean);
    const tailTokens = (duplicatedIssueMatch[3] ?? "").split(/\s+/).filter(Boolean);
    if (tailTokens.length > 0 && tailTokens.length <= seriesTokens.length) {
      const comparableTokens = seriesTokens.slice(-tailTokens.length);
      const isRepeatedTail = tailTokens.every((token, index) =>
        areSimilarTitleTokens(comparableTokens[index] || "", token),
      );
      if (isRepeatedTail) {
        return `${duplicatedIssueMatch[1] ?? ""} ${duplicatedIssueMatch[2] ?? ""}`.trim();
      }
    }
  }

  const match = /^(.*\S)\s+(\d+[A-Za-z]?)\s+(.+)$/.exec(value);
  if (!match) return value;

  const seriesTokens = (match[1] ?? "").split(/\s+/).filter(Boolean);
  const tailTokens = (match[3] ?? "").split(/\s+/).filter(Boolean);
  if (tailTokens.length === 0 || tailTokens.length > seriesTokens.length) return value;

  const comparableTokens = seriesTokens.slice(-tailTokens.length);
  const isRepeatedTail = tailTokens.every((token, index) =>
    areSimilarTitleTokens(comparableTokens[index] || "", token),
  );

  return isRepeatedTail ? `${match[1] ?? ""} ${match[2] ?? ""}`.trim() : value;
}

export function splitTitleAndNumber(sourceTitle: string, codeNumber?: string) {
  const cleaned = stripTrailingRepeatedTitleTail(
    stripMiniSeriesCountMarker(normalizeTitle(sourceTitle)),
  );
  const titleSplit = splitParentheticalTitleSuffix(cleaned);
  const normalizedTitle = titleSplit.seriesTitle;

  if (codeNumber) {
    const escapedNum = escapeRegExp(codeNumber);
    const codeNumberRegex = new RegExp(
      String.raw`^(.*?\S)\s+(?:Nr\.\s*|Band\s*|Band\s+\d+:\s*)?${escapedNum}\b(?:\s*[:\-–—]\s*|\s+)?(.*)$`,
      "i",
    );
    const codeMatch = codeNumberRegex.exec(normalizedTitle);
    if (codeMatch) {
      const rawRest = codeMatch[2]?.trim() || "";
      const cleanedRest = cleanTitleRest(rawRest);
      return {
        seriesTitle: normalizeTitle(codeMatch[1] ?? "").replace(/[:\-–—,\s]+$/, ""),
        number: codeNumber,
        title: normalizeDisplayTitle([cleanedRest, titleSplit.title].filter(Boolean).join(" ")),
      };
    }
  }

  const collectionSplit = splitCollectionPrefixTitle(normalizedTitle, titleSplit.title, codeNumber);
  if (collectionSplit) {
    return collectionSplit;
  }
  const shouldKeepEditionMarkerInSeries =
    /\((Deluxe Edition)\)$/i.test(cleaned) && titleSplit.title === "Deluxe Edition";
  const colonPatternMatch = /^(.*\S)\s+(\d+[A-Za-z]?)\s*:\s*(.+)$/.exec(normalizedTitle);
  if (colonPatternMatch) {
    return {
      seriesTitle: normalizeTitle(colonPatternMatch[1] ?? ""),
      number: colonPatternMatch[2] ?? "1",
      title: normalizeDisplayTitle(
        [colonPatternMatch[3] ?? "", titleSplit.title].filter(Boolean).join(" "),
      ),
    };
  }

  const annualMatch = /^(.*\S)\s+(Annual\s+\d+)$/i.exec(normalizedTitle);
  if (annualMatch) {
    return { seriesTitle: annualMatch[1], number: annualMatch[2], title: titleSplit.title };
  }

  const issueMatch = /^(.*\S)\s+(\d+[A-Za-z]?)$/.exec(normalizedTitle);
  if (issueMatch) {
    return {
      seriesTitle: issueMatch[1],
      number: issueMatch[2],
      title: titleSplit.title,
    };
  }

  return {
    seriesTitle: shouldKeepEditionMarkerInSeries ? cleaned : normalizedTitle,
    number: "1",
    title: shouldKeepEditionMarkerInSeries ? "" : titleSplit.title,
  };
}

export function hasGroupedIssueTitle(sourceTitle: string) {
  return /\b\d+[A-Za-z]?\s*\+\s*\d+[A-Za-z]?/.test(sourceTitle);
}

export function extractSeriesTitleFromGroupedIssueTitle(sourceTitle: string) {
  return normalizeTitle(
    sourceTitle.replace(/\s+\d+[A-Za-z]?(?:\s*\+\s*\d+[A-Za-z]?)+\s*$/, ""),
  );
}

export function buildIssueSourceTitle(seriesTitle: string, number: string) {
  const cleanSeriesTitle = normalizeTitle(seriesTitle);
  const cleanNumber = readTextValue(number);
  return cleanNumber ? `${cleanSeriesTitle} ${cleanNumber}` : cleanSeriesTitle;
}

export function extractTrailingIssueNumber(sourceTitle: string) {
  const match = /(\d+[A-Za-z]?)\s*$/.exec(sourceTitle);
  return match?.[1] ?? "";
}

export function deriveIssueNumberFromIssueCode(issueCode: string | undefined) {
  const hint = readTextValue(issueCode);
  const match = /(\d{1,4})[A-Z]?$/.exec(hint);
  if (!match?.[1]) return "";
  return String(Number.parseInt(match[1], 10));
}

export function deriveIssueNumberFromMetadataLines(lines: string[]) {
  for (const line of lines) {
    const match = ISSUE_NUMBER_PATTERN.exec(line);
    if (match?.[1]) return match[1];
  }
  return "";
}

export function filterContentLineForIssueNumber(contentLine: string, issueNumber: string) {
  const normalizedNumber = readTextValue(issueNumber);
  if (!contentLine || !normalizedNumber) return "";
  const segments = contentLine
    .replace(/^Inhalt:\s*/i, "")
    .split(/\s*;\s*/)
    .map((segment) => segment.trim())
    .filter(Boolean);
  const matchingSegment = segments.find((segment) =>
    new RegExp(`\\(Nr\\.\\s*${escapeRegExp(normalizedNumber)}\\)`, "i").test(segment.trim()),
  );
  if (matchingSegment) {
    return `Inhalt: ${matchingSegment.trim().replace(/\s*\(Nr\.\s*\d+[A-Za-z]?\)\s*/gi, "")}`;
  }
  const hasAnyNumberAnnotation = segments.some((s) => /\(Nr\.\s*\d+\)/i.test(s));
  if (hasAnyNumberAnnotation) {
    const unannotated = segments.filter((s) => !/\(Nr\.\s*\d+\)/i.test(s));
    if (unannotated.length === 1 && unannotated[0]) {
      return `Inhalt: ${unannotated[0]}`;
    }
    const num = Number.parseInt(normalizedNumber, 10);
    if (!Number.isNaN(num)) {
      const offByOne = segments.find((segment) =>
        new RegExp(`\\(Nr\\.\\s*${num + 1}\\)`, "i").test(segment.trim()),
      );
      if (offByOne && !segments.some((s) => new RegExp(`\\(Nr\\.\\s*${num}\\)`, "i").test(s))) {
        return `Inhalt: ${offByOne.trim().replace(/\s*\(Nr\.\s*\d+[A-Za-z]?\)\s*/gi, "")}`;
      }
    }
  }
  return "";
}

export function removeTrailingIssueList(value: string) {
  let index = value.length;
  let issueCount = 0;

  while (index > 0) {
    while (index > 0 && /\s/.test(value[index - 1] || "")) {
      index -= 1;
    }

    const numberEnd = index;
    while (index > 0 && /\d/.test(value[index - 1] || "")) {
      index -= 1;
    }
    if (numberEnd === index) break;
    issueCount += 1;

    while (index > 0 && /\s/.test(value[index - 1] || "")) {
      index -= 1;
    }

    if (index === 0 || value[index - 1] !== "+") break;
    index -= 1;
  }

  return issueCount > 1 ? value.slice(0, index).trimEnd() : value;
}

export function stripTrailingIssueList(value: string) {
  return normalizeTitle(removeTrailingIssueList(value));
}

export function readPageCount(value: string) {
  const lower = value.toLowerCase();
  const markerIndex = lower.indexOf("s.");
  if (markerIndex < 0) return undefined;

  let end = markerIndex;
  while (end > 0 && /\s/.test(value[end - 1] || "")) end -= 1;

  let start = end;
  while (start > 0 && /\d/.test(value[start - 1] || "")) start -= 1;

  const digits = value.slice(start, end);
  return digits && /^\d+$/.test(digits) ? digits : undefined;
}

export function isVariantIssueCode(issueCode: string) {
  return /(?<=\d)(?:CV\d*|V\d*|OEX|C|H)$/i.test(issueCode);
}

export function readVariantBaseCode(issueCode: string) {
  return issueCode.replace(/(?<=\d)(?:CV\d*|V\d*|OEX|C|H)$/i, "");
}

export function looksLikeMetadataContextLine(line: string) {
  return (
    PRODUCT_CODE_PATTERN.test(line) ||
    DATE_PATTERN.test(line) ||
    readPageCount(line) !== undefined ||
    PRICE_PATTERN.test(line) ||
    /\b(?:HC|SC)\b/i.test(line) ||
    /\b(?:Softcover|Hardcover|Heft|Mini Heft|Magazin|Prestige|Taschenbuch|Album)\b/i.test(line) ||
    /\bvariant\b/i.test(line) ||
    /\blim\./i.test(line) ||
    /comic-salon/i.test(line) ||
    /online shop/i.test(line) ||
    /exklusiv/i.test(line)
  );
}

export function readCodePosition(lines: string[], localCodeIndex: number, issueCodeHint?: string) {
  const hint = readTextValue(issueCodeHint);
  if (!hint) return 0;

  const codeLine = lines[localCodeIndex] || "";
  const matches = Array.from(codeLine.matchAll(new RegExp(PRODUCT_CODE_PATTERN.source, "g"))).map(
    (match) => match[1] ?? "",
  );
  const directIndex = matches.indexOf(hint);
  if (directIndex >= 0) return directIndex;

  for (
    let index = Math.max(0, localCodeIndex - 2);
    index <= Math.min(lines.length - 1, localCodeIndex + 2);
    index += 1
  ) {
    const nearbyMatches = Array.from(
      (lines[index] || "").matchAll(new RegExp(PRODUCT_CODE_PATTERN.source, "g")),
    ).map((match) => match[1] ?? "");
    const nearbyIndex = nearbyMatches.indexOf(hint);
    if (nearbyIndex >= 0) return nearbyIndex;
  }

  return 0;
}

export function parseMetadataLines(lines: string[], fallbackReleaseDate?: string, issueCodeHint?: string) {
  const joined = lines.join(" | ");
  const issueCode = issueCodeHint || PRODUCT_CODE_PATTERN.exec(joined)?.[1];
  const pages = readPageCountForIssueCode(lines, issueCodeHint) || readPageCount(joined);
  const releaseDate = readReleaseDateForIssueCode(lines, issueCodeHint) || DATE_PATTERN.exec(joined)?.[1];
  const limitation = readLimitationForIssueCode(lines, issueCodeHint);

  return {
    issueCode,
    pages: pages ? Number.parseInt(pages, 10) : undefined,
    format: parseFormat(joined),
    price: readPriceForIssueCode(lines, issueCodeHint) || parsePrice(joined),
    releaseDate: resolveIssueReleaseDate(releaseDate, fallbackReleaseDate),
    limitation: limitation || "",
  };
}

function readLimitationForIssueCode(lines: string[], issueCodeHint?: string) {
  const parseLim = (text: string) => {
    const m =
      /(?:auf\s+)?(\d+)\s+(?:Ex\.|Exemplar(?:e)?)/i.exec(text) ||
      /\bLim(?:\.|\s+auf)?\s*(\d+)\b/i.exec(text);
    return m?.[1] || "";
  };
  const hint = readTextValue(issueCodeHint);
  if (hint) {
    const matchingLine = lines.find((line) => line.includes(hint));
    if (matchingLine) {
      const lim = parseLim(matchingLine);
      if (lim) return lim;
    }
  }
  const joined = lines.join(" | ");
  return parseLim(joined);
}

function readReleaseDateForIssueCode(lines: string[], issueCodeHint?: string) {
  const hint = readTextValue(issueCodeHint);
  if (!hint) return "";

  const codeLineIndex = lines.findIndex((line) => line.includes(hint));
  if (codeLineIndex < 0) return "";

  const codeLine = lines[codeLineIndex] || "";
  const codeMatches = Array.from(codeLine.matchAll(new RegExp(PRODUCT_CODE_PATTERN.source, "g"))).map(
    (match) => match[1] ?? "",
  );
  const codeIndex = codeMatches.indexOf(hint);
  if (codeIndex < 0) return "";

  for (let index = codeLineIndex; index < lines.length; index += 1) {
    const line = lines[index] || "";
    const dates = Array.from(line.matchAll(new RegExp(DATE_PATTERN.source, "g"))).map((match) => match[1] ?? "");
    if (dates.length > codeIndex) return dates[codeIndex] ?? "";
    if (dates.length === 1) return dates[0] ?? "";
  }

  for (let index = codeLineIndex - 1; index >= 0; index -= 1) {
    const line = lines[index] || "";
    const dates = Array.from(line.matchAll(new RegExp(DATE_PATTERN.source, "g"))).map((match) => match[1] ?? "");
    if (dates.length > codeIndex) return dates[codeIndex] ?? "";
    if (dates.length === 1) return dates[0] ?? "";
  }

  return "";
}

function readPageCountForIssueCode(lines: string[], issueCodeHint?: string) {
  const fragment = readInlineMetadataFragmentForIssueCode(lines, issueCodeHint);
  const inlinePages = fragment ? readPageCount(fragment) : undefined;
  if (inlinePages) return inlinePages;

  return readNearbyMetadataValueForIssueCode(lines, issueCodeHint, readPageCountsFromLine);
}

function readPriceForIssueCode(lines: string[], issueCodeHint?: string) {
  const fragment = readInlineMetadataFragmentForIssueCode(lines, issueCodeHint);
  const inlinePrice = fragment && PRICE_PATTERN.test(fragment) ? parsePrice(fragment) : "";
  if (inlinePrice) return inlinePrice;

  const variantPrice = readNearbyVariantPriceForIssueCode(lines, issueCodeHint);
  if (variantPrice) return variantPrice;

  return readNearbyMetadataValueForIssueCode(lines, issueCodeHint, readPricesFromLine) || "";
}

function readInlineMetadataFragmentForIssueCode(lines: string[], issueCodeHint?: string) {
  const hint = readTextValue(issueCodeHint);
  if (!hint) return "";

  for (const line of lines) {
    if (!line.includes(hint)) continue;

    const matches = Array.from(line.matchAll(new RegExp(PRODUCT_CODE_PATTERN.source, "g")));
    const currentIndex = matches.findIndex((match) => (match[1] ?? "") === hint);
    if (currentIndex < 0) continue;

    const start = matches[currentIndex]?.index ?? 0;
    const end = matches[currentIndex + 1]?.index ?? line.length;
    return line.slice(start, end).trim();
  }

  return "";
}

function readNearbyMetadataValueForIssueCode(
  lines: string[],
  issueCodeHint: string | undefined,
  extractor: (line: string) => string[],
) {
  const hint = readTextValue(issueCodeHint);
  if (!hint) return "";

  const codeLineIndex = lines.findIndex((line) => line.includes(hint));
  if (codeLineIndex < 0) return "";

  const codePosition = readCodePosition(lines, codeLineIndex, hint);
  const nearbyIndexes: number[] = [];

  for (let offset = 0; offset <= 2; offset += 1) {
    nearbyIndexes.push(codeLineIndex - offset, codeLineIndex + offset);
  }

  for (const index of nearbyIndexes) {
    if (index < 0 || index >= lines.length) continue;
    const values = extractor(lines[index] || "");
    if (values.length > codePosition && values[codePosition]) return values[codePosition] ?? "";
    if (values.length === 1) return values[0] ?? "";
  }

  return "";
}

function readNearbyVariantPriceForIssueCode(lines: string[], issueCodeHint?: string) {
  const hint = readTextValue(issueCodeHint);
  if (!hint || !isVariantIssueCode(hint)) return "";

  const codeLineIndex = lines.findIndex((line) => line.includes(hint));
  if (codeLineIndex < 0) return "";

  for (let index = codeLineIndex - 1; index >= Math.max(0, codeLineIndex - 3); index -= 1) {
    const line = lines[index] || "";
    if (!PRICE_PATTERN.test(line)) continue;
    if (!/(?:lim\.|Ex\.|Variant)/i.test(line)) continue;
    return parsePrice(line);
  }

  return "";
}

function resolveIssueReleaseDate(
  releaseDate: string | undefined,
  fallbackReleaseDate: string | undefined,
) {
  if (releaseDate) return toIsoDate(releaseDate);
  if (fallbackReleaseDate && fallbackReleaseDate !== "1900-01-01") return fallbackReleaseDate;
  return undefined;
}

function parseFormat(line: string) {
  if (/\bHC\b/i.test(line)) return "Hardcover";
  if (/\bSC\b/i.test(line)) return "Softcover";
  const known = KNOWN_FORMATS.find((format) =>
    new RegExp(String.raw`\b${escapeRegExp(format)}\b`, "i").test(line),
  );
  return known;
}

function parsePrice(line: string) {
  const match = PRICE_PATTERN.exec(line)?.[1];
  if (!match) return "0";
  return match.replaceAll(",", ".");
}

function readPageCountsFromLine(line: string) {
  return Array.from(line.matchAll(/(\d+)\s*S\./gi)).map((match) => match[1] ?? "");
}

function readPricesFromLine(line: string) {
  return Array.from(line.matchAll(new RegExp(PRICE_PATTERN.source, "g"))).map((match) =>
    (match[1] ?? "").replaceAll(",", "."),
  );
}

function toIsoDate(value: string) {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  if (!match) return "1900-01-01";
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function extractExplicitVariantLabel(title: string, lines: string[] = []): string {
  const combined = [title, ...lines].join(" ");
  const letterMatch = /\b(?:Hardcover-)?(?:Variant(?:-Cover)?|Cover)\s+([A-Z0-9]+)\b/i.exec(combined);
  if (letterMatch) {
    return `Variant ${letterMatch[1].toUpperCase()}`;
  }
  if (/\b(?:Hardcover-)?Variant(?:-Cover)?\b/i.test(combined)) {
    return "Variant";
  }
  return "";
}

export function deriveVariantLabel(variantIndex: number) {
  return toVariantLetter(variantIndex);
}

function toVariantLetter(variantIndex: number) {
  let remaining = Math.max(0, Math.floor(variantIndex));
  let result = "";

  do {
    result = String.fromCharCode(65 + (remaining % 26)) + result;
    remaining = Math.floor(remaining / 26) - 1;
  } while (remaining >= 0);

  return result;
}

export function normalizeStoryReferenceText(value: string) {
  return value
    .replaceAll(/[–—−]/g, "-")
    .replaceAll(/([A-Za-zÄÖÜäöüß])-\s+([a-zäöüß])/g, "$1$2")
    .replaceAll(/([A-Za-zÄÖÜäöüß])-\s+([A-ZÄÖÜ])/g, "$1-$2")
    .replaceAll(/\s+/g, " ")
    .trim();
}

function normalizeMaterialContentConnectors(value: string) {
  return value
    .replace(/\s*&\s+Material aus\b/gi, "; Material aus")
    .replace(
      /(\b(?:Annual\s+\d+|\d+[A-Z]?(?:-\d+[A-Z]?)?)\b)\s+und\s+(?=[A-ZÄÖÜ])/g,
      "$1; ",
    );
}

function normalizeStorySeriesTitle(value: string) {
  return normalizeStoryReferenceText(value)
    .replaceAll(/\s*\(\d{4}\)\s*/g, " ")
    .replaceAll(/\s+,/g, ",")
    .replaceAll(/\s+/g, " ")
    .trim();
}

function normalizePreviewStoryParserInput(value: string) {
  return value
    .replace(/\s*\(\d{4}\)\s*$/g, "")
    .trim();
}

function cleanStoryReferenceSegment(segment: string) {
  return normalizeStoryReferenceText(segment)
    .replace(/^Material aus(?:\s+Inhalt:)?\s*/i, "")
    .replace(/\bu\.\s*a\.?\s*$/i, "")
    .replace(/\.$/, "")
    .trim();
}

function looksLikeStandaloneStoryReference(value: string) {
  if (!value) return false;
  if (value.length > 120) return false;

  const words = value.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 12) return false;

  const sentenceLikeSignals = [" und ", " oder ", " aber ", " doch ", " als ", " weil ", " wenn ", " dass "];
  if (sentenceLikeSignals.some((signal) => ` ${value.toLocaleLowerCase("de-DE")} `.includes(signal))) {
    return false;
  }

  return /[A-Za-zÄÖÜäöüß]/.test(value);
}

function parseStandaloneContentReference(contentText: string) {
  const seriesTitle = normalizeStorySeriesTitle(contentText);
  if (!looksLikeStandaloneStoryReference(seriesTitle)) return null;

  return {
    seriesTitle,
    volume: 1,
    issueNumber: "1",
  };
}

function parseStoryReferenceSegment(segment: string) {
  const cleanedSegment = cleanStoryReferenceSegment(segment);
  if (!cleanedSegment) return [];

  const parsed = parseStoryReferences(normalizePreviewStoryParserInput(cleanedSegment));
  if (!parsed.error && parsed.references.length > 0) {
    return parsed.references.map((reference) => ({
      ...reference,
      seriesTitle: normalizeStorySeriesTitle(reference.seriesTitle),
    }));
  }

  const standaloneReference = parseStandaloneContentReference(cleanedSegment);
  return standaloneReference ? [standaloneReference] : [];
}

function splitStoryReferenceSegments(value: string) {
  const majorSplit = value
    .split(/[;\n\r]+|\s+\/\s+|\s+und\s+(?=[A-ZÄÖÜ])/i)
    .map((segment) => segment.trim())
    .filter(Boolean);
  return majorSplit.flatMap((segment) => {
    const parts: string[] = [];
    let current = "";

    for (let index = 0; index < segment.length; index += 1) {
      const char = segment[index] || "";
      const next = segment[index + 1] || "";
      if (char === "," && /\s/.test(next)) {
        const remainingSegment = segment.slice(index);
        if (/^,\s*(?:White|Weiss)\s*&\s*(?:Red|Rot|Blood|Blut)\b/i.test(remainingSegment)) {
          current += char;
          continue;
        }
        const remainder = segment.slice(index + 1).trimStart();
        if (/^[A-ZÄÖÜ]/.test(remainder)) {
          parts.push(current.trim());
          current = "";
          continue;
        }
      }
      current += char;
    }

    parts.push(current.trim());
    return parts.filter(Boolean);
  });
}

export function parseContentReference(contentLine: string) {
  if (!contentLine) return null;
  const normalized = normalizeMaterialContentConnectors(
    normalizeStoryReferenceText(contentLine.replace(/^Inhalt:\s*/i, "").trim()),
  );
  if (!normalized) return null;

  const references = splitStoryReferenceSegments(normalized)
    .map((segment) => segment.trim())
    .filter(Boolean)
    .flatMap((segment) => parseStoryReferenceSegment(segment));

  if (references.length === 0) {
    const standaloneReference = parseStandaloneContentReference(normalized);
    if (standaloneReference) {
      return { references: [standaloneReference] };
    }
  }

  return references.length > 0 ? { references } : null;
}

export function shouldWarnForUnparsedContent(contentLine: string) {
  const normalized = normalizeStoryReferenceText(
    contentLine.replace(/^Inhalt:\s*/i, "").trim(),
  );
  if (!normalized) return false;

  const hasReferenceLikeSignal =
    /\bAnnual\s+\d+\b/i.test(normalized) ||
    /\b\d+[A-Z]?(?:-\d+[A-Z]?)?\b/.test(normalized);

  return hasReferenceLikeSignal;
}

export function readContentCompletenessWarnings(contentLine: string) {
  const normalized = normalizeStoryReferenceText(
    contentLine.replace(/^Inhalt:\s*/i, "").trim(),
  );
  if (!normalized) return [];

  const warnings: string[] = [];

  if (/\bu\.\s*a\.?\b/i.test(normalized)) {
    warnings.push("Inhalt ist unvollständig angegeben (u. a.)");
  }

  if (/\bMaterial aus\b/i.test(normalized)) {
    warnings.push("Inhalt enthält zusätzliches, nicht vollständig aufgeschlüsseltes Material");
  }

  return warnings;
}

export function deriveSourceTitleFromContentReference(
  contentReference: { references: Array<{ seriesTitle: string; volume: number; issueNumber: string }> } | null,
  issueCode: string | undefined,
) {
  if (!contentReference || contentReference.references.length === 0) return "";

  const normalizedSeriesTitles = Array.from(
    new Set(
      contentReference.references.map((reference) =>
        normalizeTitle(reference.seriesTitle).replaceAll(/\s*\(\d{4}\)\s*$/g, "").trim(),
      ),
    ),
  ).filter(Boolean);

  if (normalizedSeriesTitles.length !== 1) return "";

  const issueNumber = deriveIssueNumberFromIssueCode(readTextValue(issueCode));
  if (!issueNumber) return "";

  return buildIssueSourceTitle(normalizedSeriesTitles[0] || "", issueNumber);
}

export function shouldPreferContentDerivedSourceTitle(
  sourceTitle: string,
  contentDerivedSourceTitle: string,
  fallbackCode: string,
) {
  if (!contentDerivedSourceTitle) return false;

  const normalizedSourceTitle = normalizeTitle(sourceTitle);
  if (!normalizedSourceTitle) return true;
  if (normalizedSourceTitle === fallbackCode) return true;
  if (splitCollectionPrefixTitle(normalizedSourceTitle, "")) return false;
  if (hasGroupedIssueTitle(normalizedSourceTitle)) return false;
  if (
    normalizedSourceTitle !== contentDerivedSourceTitle &&
    normalizedSourceTitle.endsWith(contentDerivedSourceTitle)
  ) {
    return true;
  }

  return false;
}

export function resolveSourceTitleFromContent(
  sourceTitle: string,
  contentReference: { references: Array<{ seriesTitle: string; volume: number; issueNumber: string }> } | null,
  issueCode: string | undefined,
) {
  const contentDerivedSourceTitle = deriveSourceTitleFromContentReference(contentReference, issueCode);
  return shouldPreferContentDerivedSourceTitle(sourceTitle, contentDerivedSourceTitle, readTextValue(issueCode))
    ? contentDerivedSourceTitle
    : sourceTitle;
}

export function isProductCodeOnlyLine(line: string) {
  const tokens = line.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;

  return tokens.every((token) => /^[A-Z]{4,}\d{3,}[A-Z0-9]*$/i.test(token));
}

export function isPromotionalTitleNoise(line: string) {
  return /\b(?:online shop|exklusives variant|comic-salon|erlangen)\b/i.test(line);
}

export function extractBandTitle(line: string) {
  const trimmed = line.trim();
  if (!trimmed.toUpperCase().startsWith("BAND ")) return "";

  const colonIndex = trimmed.indexOf(":");
  if (colonIndex < 0) return "";

  const header = trimmed.slice(0, colonIndex);
  const digits = header.replaceAll(/\D/g, "");
  if (!digits) return "";

  return trimmed.slice(colonIndex + 1).trim();
}
