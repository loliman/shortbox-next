import type { PreviewImportDraft, PreviewImportQueue } from "../types/preview-import";
import type { PdfLayoutDocument } from "../types/pdf-layout";
import { analyzePreviewImportLayoutPages } from "./preview-import-layout";
import {
  areSimilarTitleTokens,
  buildIssueSourceTitle,
  cleanTitleRest,
  collapseDuplicatedTitlePhrase,
  createEmptyIssueValues,
  createId,
  DATE_PATTERN,
  deriveIssueNumberFromIssueCode,
  deriveIssueNumberFromMetadataLines,
  deriveSourceTitleFromContentReference,
  deriveVariantLabel,
  ensureFieldItemClientId,
  extractBandTitle,
  extractExplicitVariantLabel,
  extractSeriesTitleFromGroupedIssueTitle,
  extractTrailingIssueNumber,
  filterContentLineForIssueNumber,
  hasGroupedIssueTitle,
  isProductCodeOnlyLine,
  isPromotionalTitleNoise,
  isVariantIssueCode,
  looksLikeMetadataContextLine,
  normalizeDisplayTitle,
  normalizeLooseSearchValue,
  normalizeStoryReferenceText,
  normalizeTitle,
  PAGE_BREAK_TOKEN,
  parseContentReference,
  parseMetadataLines,
  PRICE_PATTERN,
  PRODUCT_CODE_PATTERN,
  readCodePosition,
  readContentCompletenessWarnings,
  readPageCount,
  readTextValue,
  readVariantBaseCode,
  resolveSourceTitleFromContent,
  shouldPreferContentDerivedSourceTitle,
  shouldWarnForUnparsedContent,
  splitTitleAndNumber,
  stripTrailingIssueList,
  TITLE_LETTER_PATTERN,
  TITLE_UPPERCASE_PATTERN,
} from "./preview-import-metadata";

export { extractExplicitVariantLabel } from "./preview-import-metadata";

export interface PreviewImportSeriesMatchReader {
  findDeSeriesByTitle(title: string): Promise<Array<{ title?: string; volume?: number }>>;
  findUsSeriesByTitle?(title: string): Promise<Array<{ title?: string; volume?: number }>>;
}

export interface ParsePreviewImportOptions {
  fileName: string;
  text: string;
  layout?: PdfLayoutDocument;
  seriesReader: PreviewImportSeriesMatchReader;
}

export async function parsePreviewImportQueue(
  options: ParsePreviewImportOptions,
): Promise<PreviewImportQueue> {
  const seriesReader = createCachedSeriesReader(options.seriesReader);
  const relevantPreviewText = extractRelevantPreviewText(options.text);
  const lines = normalizeLines(relevantPreviewText);
  const layoutDrafts = options.layout
    ? await parseLayoutAnchoredDrafts(options.layout, seriesReader)
    : [];
  const blocks = splitPreviewBlocks(lines);
  const blockDrafts = (
    await Promise.all(blocks.map((block, index) => parseBlockToDrafts(block, index, seriesReader)))
  ).flat();
  const codeDrafts = await parseCodeAnchoredDrafts(lines, seriesReader, [...layoutDrafts, ...blockDrafts]);
  const drafts = sortPreviewDraftsByPdfOrder(
    fillMissingSiblingMetadata(
      attachDerivedVariantParents(
        dedupeDraftsByIssueCode([...layoutDrafts, ...blockDrafts, ...codeDrafts]),
      ),
    ),
    relevantPreviewText,
  );

  if (drafts.length === 0) {
    throw new Error("Aus der PDF konnten keine verwertbaren Ausgaben erkannt werden");
  }

  return {
    id: createId("queue"),
    fileName: options.fileName,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    drafts,
  };
}

function createCachedSeriesReader(seriesReader: PreviewImportSeriesMatchReader): PreviewImportSeriesMatchReader {
  const cache = new Map<string, Promise<Array<{ title?: string; volume?: number }>>>();

  function readCachedMatches(
    scope: "de" | "us",
    title: string,
    reader: (() => Promise<Array<{ title?: string; volume?: number }>>) | undefined,
  ) {
    const normalizedTitle = normalizeLooseSearchValue(title);
    if (!normalizedTitle || !reader) return Promise.resolve([]);

    const cacheKey = `${scope}:${normalizedTitle}`;
    const cached = cache.get(cacheKey);
    if (cached) return cached;

    const next = reader().catch(() => []);
    cache.set(cacheKey, next);
    return next;
  }

  return {
    findDeSeriesByTitle(title: string) {
      return readCachedMatches("de", title, () => seriesReader.findDeSeriesByTitle(title));
    },
    findUsSeriesByTitle(title: string) {
      return readCachedMatches("us", title, () => seriesReader.findUsSeriesByTitle?.(title) ?? Promise.resolve([]));
    },
  };
}

function sortPreviewDraftsByPdfOrder(drafts: PreviewImportDraft[], relevantPreviewText: string) {
  return [...drafts].sort((left, right) => {
    const leftGroupKey = left.variantOfDraftId
      ? drafts.find((draft) => draft.id === left.variantOfDraftId)?.issueCode ?? left.issueCode
      : left.issueCode;
    const rightGroupKey = right.variantOfDraftId
      ? drafts.find((draft) => draft.id === right.variantOfDraftId)?.issueCode ?? right.issueCode
      : right.issueCode;

    const leftIndex = readIssueCodePosition(relevantPreviewText, leftGroupKey);
    const rightIndex = readIssueCodePosition(relevantPreviewText, rightGroupKey);

    if (leftIndex !== rightIndex) return leftIndex - rightIndex;
    if (left.variantOfDraftId && !right.variantOfDraftId) return 1;
    if (!left.variantOfDraftId && right.variantOfDraftId) return -1;

    return readVariantRank(left.values.variant) - readVariantRank(right.values.variant);
  });
}

function readIssueCodePosition(text: string, issueCode: string | undefined) {
  if (!issueCode) return Number.MAX_SAFE_INTEGER;
  const index = text.indexOf(issueCode);
  return index >= 0 ? index : Number.MAX_SAFE_INTEGER;
}

function readVariantRank(variant: string | undefined) {
  if (!variant) return 0;
  const normalized = variant.trim().toUpperCase();
  if (!normalized) return 0;
  return normalized.charCodeAt(0) - 64;
}

function dedupeDraftsByIssueCode(drafts: PreviewImportDraft[]) {
  const seen = new Set<string>();
  const result: PreviewImportDraft[] = [];

  for (const draft of drafts) {
    const key = readTextValue(draft.issueCode);
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    result.push(draft);
  }

  return result;
}

async function parseLayoutAnchoredDrafts(
  layout: PdfLayoutDocument,
  seriesReader: PreviewImportSeriesMatchReader,
) {
  const analyses = analyzePreviewImportLayoutPages(layout.pages);
  const drafts = await Promise.all(
    analyses.flatMap((analysis) => {
      const isComicConPage = /Comic\s+Con.*Stuttgart|CCon.*Stuttgart/i.test(
        analysis.page.items.map((it) => it.text).join(" "),
      );
      return analysis.anchors
        .filter((anchor) => shouldUseLayoutAnchor(analysis.usesMultiColumnPattern, anchor))
        .map(async (anchor) => {
          const metadataLines = anchor.metadataBlock.rows.length > 0
            ? anchor.metadataBlock.rows.map((row) => row.text)
            : [anchor.metadataBlock.text];
          const rawSourceTitle = composeLayoutSourceTitle(anchor);
          const groupedIssueNumber = hasGroupedIssueTitle(rawSourceTitle)
            ? deriveIssueNumberFromIssueCode(anchor.issueCode)
            : "";
          const sourceTitle = hasGroupedIssueTitle(rawSourceTitle)
            ? buildIssueSourceTitle(
                extractSeriesTitleFromGroupedIssueTitle(rawSourceTitle),
                groupedIssueNumber || extractTrailingIssueNumber(rawSourceTitle),
              )
            : rawSourceTitle;
          const draft = await buildDraft({
            draftId: createId(`layout-draft-${anchor.issueCode}`),
            sourceTitle: sourceTitle || anchor.issueCode,
            metadataLines,
            contentLine: anchor.contentText || anchor.contentRow?.text || "",
            seriesReader,
            isVariant: deriveStandaloneVariant(metadataLines, metadataLines.length - 1, anchor.issueCode),
            issueCodeHint: anchor.issueCode,
            isComicConPage,
          });

          draft.issueCode = anchor.issueCode;
          return draft;
        });
    }),
  );

  return attachDerivedVariantParents(drafts);
}

function shouldUseLayoutAnchor(
  usesMultiColumnPattern: boolean,
  anchor: {
    issueCode: string;
    titleText: string;
    titleRows: Array<{ text: string }>;
    contentRow: { text: string } | null;
    confidence: number;
    collectionTitleText?: string;
  },
) {
  const titleText = normalizeTitle(anchor.titleText);
  const groupedIssueTitle = hasGroupedIssueTitle(titleText);
  const isTitleOnlyAnchor =
    !anchor.contentRow?.text &&
    anchor.titleRows.length >= 1;
  const minimumConfidence = groupedIssueTitle
    ? 3
    : anchor.collectionTitleText
      ? 2
      : isTitleOnlyAnchor
        ? 2
        : 4;
  if (anchor.confidence < minimumConfidence) return false;
  if (!titleText || normalizeLooseSearchValue(titleText) === normalizeLooseSearchValue(anchor.issueCode)) {
    return false;
  }
  if (looksLikeFragmentaryLayoutTitle(anchor.titleRows, titleText)) {
    return false;
  }

  if (usesMultiColumnPattern) {
    return Boolean(anchor.contentRow?.text) ||
      titleText.includes(":") ||
      groupedIssueTitle ||
      isTitleOnlyAnchor;
  }

  return Boolean(anchor.contentRow?.text) || Boolean(anchor.collectionTitleText) || anchor.titleRows.length >= 1;
}

function looksLikeFragmentaryLayoutTitle(
  titleRows: Array<{ text: string }>,
  titleText: string,
) {
  if (titleRows.length !== 1) return false;
  const normalized = normalizeTitle(titleText);
  const words = normalized.split(/\s+/).filter(Boolean);
  if (words.length > 3) return false;

  return /^(?:Der|Die|Das|Des|Dem|Den|Von|Vom|Am|Im|In)\b/.test(normalized);
}

function stripMarketingTeasers(value: string): string {
  if (!value) return "";
  let cleaned = value;
  cleaned = cleaned.replace(
    /^(?:Dezember\s+im\s+Kino|Ab\s+\d+\.\s+\w+\s+im\s+Kino|Im\s+Kino|Finalausgabe!|Finalausgabe|Neu!|Exklusiv!)\s*[:\-–—]?\s*/i,
    "",
  );
  return cleaned.trim();
}

function composeLayoutSourceTitle(anchor: {
  titleRows: Array<{ text: string; items?: Array<{ text: string; fillColor?: string }>; height?: number; y?: number }>;
  titleText: string;
  contentText?: string;
  collectionTitleText?: string;
}) {
  const cleanedTitleRows = cleanLayoutTitleRows(anchor.titleRows, anchor.collectionTitleText);

  let title = "";
  const colorSplitTitle = deriveColorSplitLayoutTitle(cleanedTitleRows);
  if (colorSplitTitle) {
    title = colorSplitTitle;
  } else {
    const filteredRows = cleanedTitleRows
      .filter((row) => !anchor.collectionTitleText || !areSimilarTitleTokens(row.text, anchor.collectionTitleText))
      .map((row) => trimDecorativeLetterWall(normalizeDisplayTitle(row.text)))
      .filter(Boolean);
    const titleRows = filteredRows.length > 0
      ? filteredRows
      : cleanedTitleRows.map((row) => trimDecorativeLetterWall(normalizeDisplayTitle(row.text))).filter(Boolean);
    if (titleRows.length === 0) return stripMarketingTeasers(normalizeDisplayTitle(anchor.collectionTitleText || ""));

    const singleContentSeriesTitle = deriveSingleContentSeriesTitle(anchor.contentText || "");
    if (singleContentSeriesTitle) {
      const firstRow = normalizeTitle(titleRows[0] || "").replace(/:\s*$/, "");
      if (normalizeLooseSearchValue(firstRow) === normalizeLooseSearchValue(singleContentSeriesTitle)) {
        title = singleContentSeriesTitle;
      }
    }

    if (!title) {
      const first = titleRows[0] || "";
      const remainder = normalizeDisplayTitle(titleRows.slice(1).join(" "));
      const seriesWithNumberPrefix = /^(.*\S)\s+(\d+[A-Za-z]?)\s*:\s*$/.exec(first);

      if (seriesWithNumberPrefix && remainder) {
        title = `${normalizeTitle(seriesWithNumberPrefix[1] || "")} ${seriesWithNumberPrefix[2] || "1"}: ${remainder}`;
      } else {
        const combined = normalizeDisplayTitle([first, remainder].filter(Boolean).join(" "));
        if (titleRows.length === 1) {
          title = trimDecorativeLetterWall(normalizeTitle(titleRows[0] || ""));
        } else {
          title = combined;
        }
      }
    }
  }

  const collectionTitle = normalizeDisplayTitle(anchor.collectionTitleText || "");
  if (collectionTitle && title) {
    if (normalizeLooseSearchValue(title).startsWith(normalizeLooseSearchValue(collectionTitle))) {
      return stripMarketingTeasers(title);
    }
    const separator = /,\s*$/.test(collectionTitle) ? " " : ": ";
    return stripMarketingTeasers(`${collectionTitle}${separator}${title}`);
  }

  if (collectionTitle && !title) {
    return stripMarketingTeasers(collectionTitle);
  }

  return stripMarketingTeasers(title);
}

function cleanLayoutTitleRows(
  titleRows: Array<{ text: string; items?: Array<{ text: string; fillColor?: string }>; height?: number; y?: number }>,
  collectionTitleText?: string,
) {
  const candidateRows = collectionTitleText
    ? titleRows.filter((row) => !areSimilarTitleTokens(row.text, collectionTitleText))
    : titleRows;
  const effectiveRows = candidateRows.length > 0 ? candidateRows : titleRows;
  const maxHeight = Math.max(...effectiveRows.map((row) => row.height ?? 0), 0);
  const cleaned = effectiveRows.filter(
    (row) => !shouldDiscardLayoutTitleRow(row.text, row.height, maxHeight),
  );
  if (cleaned.length <= 1) return cleaned.length > 0 ? cleaned : effectiveRows;

  const clustered: typeof cleaned = [cleaned[0]];
  for (let i = 1; i < cleaned.length; i++) {
    const prev = clustered[clustered.length - 1];
    const curr = cleaned[i];
    if (prev.y != null && curr.y != null && Math.abs(prev.y - curr.y) > 45) {
      break;
    }
    clustered.push(curr);
  }
  return clustered;
}

function deriveColorSplitLayoutTitle(
  titleRows: Array<{ text: string; items?: Array<{ text: string; fillColor?: string }> }>,
) {
  if (titleRows.length === 0) return "";

  const coloredRows = titleRows
    .map((row) => {
      const items = row.items?.filter((item) => readTextValue(item.text)) ?? [];
      if (items.length === 0) return null;

      const coloredStartIndex = items.findIndex((item) => isHighlightedPdfColor(item.fillColor));
      if (coloredStartIndex < 0) return null;

      const prefixItems = items.slice(0, coloredStartIndex);
      const highlightedItems = items.slice(coloredStartIndex);
      const prefixText = normalizeTitle(prefixItems.map((item) => item.text).join(" "));
      const highlightedText = normalizeTitle(highlightedItems.map((item) => item.text).join(" "));
      if (!highlightedText) return null;

      return {
        prefixText: trimDecorativeLetterWall(prefixText),
        highlightedText: trimDecorativeLetterWall(highlightedText),
      };
    })
    .filter((row): row is { prefixText: string; highlightedText: string } => row !== null);

  if (coloredRows.length === 0) return "";

  const firstRow = coloredRows[0];
  if (!firstRow) return "";
  if (!firstRow.prefixText && coloredRows.length < titleRows.length) {
    return "";
  }

  const combinedHighlightedText = normalizeDisplayTitle(
    coloredRows.map((row) => row.highlightedText).join(" "),
  );
  if (!combinedHighlightedText) return "";

  return trimDecorativeLetterWall(
    normalizeDisplayTitle([firstRow.prefixText, combinedHighlightedText].filter(Boolean).join(" ")),
  );
}

function isHighlightedPdfColor(fillColor: string | undefined) {
  const normalized = readTextValue(fillColor).toLowerCase();
  return [
    "#ed1d24",
    "#e21b22",
    "#0066cc",
    "#0055aa",
    "#00a0e3",
    "#e30613",
    "#ffcc00",
  ].includes(normalized);
}

function shouldDiscardLayoutTitleRow(value: string, height: number | undefined, maxHeight: number) {
  const normalized = collapseDuplicatedTitlePhrase(normalizeTitle(value));
  if (!normalized) return true;
  if (/^\d{1,3}$/.test(normalized)) return true;
  if (/^(?:Cover|Folgt)$/i.test(normalized)) return true;
  if (/^(?:Vorläufiges Cover|Cover Folgt|E-Manga|Manga)$/i.test(normalized)) return true;
  if (/\b(?:E-Manga)\b/i.test(normalized)) return true;
  if (/©|\bCopyright\b/i.test(value)) return true;
  if (/Parental\s+Advisory|Advisory\s+Parental|Content\s+Explicit|Bonus\s+Digital\s+Edition/i.test(value)) return true;
  if (/^(?:Fantasy|Horror|Action|Sci-Fi|Superhelden|Crime|Graphic Novel)$/i.test(normalized)) return true;
  if (height != null && height > 0 && height < 7) return true;
  if (
    maxHeight > 0 &&
    (height ?? 0) > 0 &&
    (height ?? 0) <= maxHeight * 0.45
  ) {
    return true;
  }
  if (looksLikeDecorativeLetterWall(normalized)) return true;
  if (looksLikeCreatorCreditRow(normalized)) return true;
  return false;
}

function looksLikeCreatorCreditRow(value: string) {
  return value.includes("•") || value.includes("·");
}

function looksLikeDecorativeLetterWall(value: string) {
  const tokens = value.split(/\s+/).filter(Boolean);
  if (tokens.length < 24) return false;
  const decorativeTokens = tokens.filter(
    (token) => /^[A-ZÄÖÜ]$/u.test(token) || /^[,.:;&!?-]+$/u.test(token),
  );
  if (decorativeTokens.length / tokens.length < 0.9) return false;

  const letterTokens = decorativeTokens.filter((token) => /^[A-ZÄÖÜ]$/u.test(token));
  if (letterTokens.length < 24) return false;

  const distinctTokens = new Set(letterTokens);
  return distinctTokens.size <= 12;
}

function trimDecorativeLetterWall(value: string) {
  const suffixMatch = /^(.*?)(?:\s+(?:[A-ZÄÖÜ]|[,.:;&!?-])(?:\s+(?:[A-ZÄÖÜ]|[,.:;&!?-])){23,})$/u.exec(value);
  if (suffixMatch?.[1]) {
    return suffixMatch[1].trim();
  }

  const tokens = value.split(/\s+/).filter(Boolean);
  if (tokens.length < 24) return value;

  for (let index = 0; index <= tokens.length - 24; index += 1) {
    const remainder = tokens.slice(index);
    const decorativeTokens = remainder.filter(
      (token) => /^[A-ZÄÖÜ]$/u.test(token) || /^[,.:;&!?-]+$/u.test(token),
    );
    const letterTokens = decorativeTokens.filter((token) => /^[A-ZÄÖÜ]$/u.test(token));

    if (decorativeTokens.length / remainder.length < 0.9) continue;
    if (letterTokens.length < 24) continue;
    if (new Set(letterTokens).size > 12) continue;

    return tokens.slice(0, index).join(" ").trim();
  }

  return value;
}

function deriveSingleContentSeriesTitle(contentText: string) {
  const contentReference = parseContentReference(contentText);
  if (!contentReference || contentReference.references.length === 0) return "";

  const normalizedSeriesTitles = Array.from(
    new Set(
      contentReference.references.map((reference) =>
        normalizeTitle(reference.seriesTitle).replaceAll(/\s*\(\d{4}\)\s*$/g, "").trim(),
      ),
    ),
  ).filter(Boolean);

  return normalizedSeriesTitles.length === 1 ? normalizedSeriesTitles[0] || "" : "";
}

function fillMissingSiblingMetadata(drafts: PreviewImportDraft[]) {
  for (const draft of drafts) {
    const issueCode = readTextValue(draft.issueCode);
    const seriesTitle = readTextValue(draft.values.series.title);
    if (!issueCode || !seriesTitle) continue;
    if (draft.values.pages && draft.values.price && draft.values.format) continue;

    const family = readIssueCodeFamily(issueCode);
    const draftNumber = Number.parseInt(readTextValue(draft.values.number), 10);
    const sibling = drafts
      .filter((candidate) => candidate !== draft)
      .filter((candidate) => !candidate.variantOfDraftId)
      .filter((candidate) => readIssueCodeFamily(readTextValue(candidate.issueCode)) === family)
      .filter((candidate) => readTextValue(candidate.values.series.title) === seriesTitle)
      .sort((left, right) => {
        const leftDistance = Math.abs(
          (Number.parseInt(readTextValue(left.values.number), 10) || Number.MAX_SAFE_INTEGER) - draftNumber,
        );
        const rightDistance = Math.abs(
          (Number.parseInt(readTextValue(right.values.number), 10) || Number.MAX_SAFE_INTEGER) - draftNumber,
        );
        return leftDistance - rightDistance;
      })[0];

    if (!sibling) continue;

    if (!draft.values.pages) draft.values.pages = sibling.values.pages;
    if (!draft.values.price || draft.values.price === "0") draft.values.price = sibling.values.price;
    if (!draft.values.format) draft.values.format = sibling.values.format;
  }

  return drafts;
}

function readIssueCodeFamily(issueCode: string) {
  return issueCode.replace(/\d+[A-Z]*$/i, "");
}

function normalizeLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => normalizeLine(line))
    .filter(Boolean)
    .filter((line) => !isNoiseLine(line));
}

function extractRelevantPreviewText(text: string) {
  const pages = text
    .split(/\n\s*\n/)
    .map((page) => page.trim())
    .filter(Boolean);

  return pages
    .filter((page) =>
      page
        .split(/\r?\n/)
        .map((line) => normalizeLine(line))
        .some((line) => isNeuheitenHeading(line)),
    )
    .join(`\n${PAGE_BREAK_TOKEN}\n`);
}

function normalizeLine(line: string) {
  return line
    .replaceAll(/\s+/g, " ")
    .replaceAll(/[‐‑–—]/g, "-")
    .trim();
}

function isNoiseLine(line: string) {
  return (
    line === "" ||
    /^MARVEL ©/i.test(line) ||
    /^©\s*&\s*™\s*DC\.$/i.test(line) ||
    isNeuheitenHeading(line) ||
    /^N E U E(?:\s+N E U E)*$/i.test(line) ||
    /^SERIE(?:\s+SERIE)*$/i.test(line) ||
    looksLikeSpacedLettersLine(line) ||
    /^\d+$/.test(line) ||
    /^COVER FOLGT$/i.test(line)
  );
}

function isStoryLine(line: string) {
  return /^Story\b/i.test(line);
}

function isContentLine(line: string) {
  return /^Inhalt:/i.test(line);
}

function isNeuheitenHeading(line: string) {
  return /^N E U H E I T E N$/i.test(line);
}

function looksLikeSpacedLettersLine(line: string) {
  return /^(?:[A-ZÄÖÜ]\s+){2,}[A-ZÄÖÜ]$/i.test(line);
}

function splitPreviewBlocks(lines: string[]) {
  const blocks: string[][] = [];
  let current: string[] = [];

  for (const line of lines) {
    if (line === PAGE_BREAK_TOKEN) {
      if (current.length > 0) blocks.push(current);
      current = [];
      continue;
    }

    if (looksLikeBlockTitle(line) && current.some((entry) => isContentLine(entry)) && hasMetadataLine(current)) {
      blocks.push(current);
      current = [line];
      continue;
    }

    current.push(line);
  }

  if (current.length > 0) blocks.push(current);
  return blocks.filter((block) => block.some((line) => isContentLine(line)) && hasMetadataLine(block));
}

function looksLikeBlockTitle(line: string) {
  if (line.length < 4) return false;
  if (isStoryLine(line) || /^Zeichnungen\b/i.test(line) || /^Inhalt:/i.test(line)) return false;
  if (PRODUCT_CODE_PATTERN.test(line)) return false;
  if (isProductCodeOnlyLine(line)) return false;
  if (isPromotionalTitleNoise(line)) return false;
  if (PRICE_PATTERN.test(line) || readPageCount(line) !== undefined) return false;
  if (/\b\d+\s*Ex\./i.test(line) || /\bvariant-cover\b/i.test(line)) return false;

  const letters = line.replaceAll(/[^A-Za-zÄÖÜäöüß]/g, "");
  if (letters.length === 0) return false;
  const upperRatio = letters.replaceAll(/[^A-ZÄÖÜ]/g, "").length / letters.length;
  return upperRatio > 0.6;
}

function hasMetadataLine(block: string[]) {
  const contentIndex = block.findIndex((line) => isContentLine(line));
  if (contentIndex < 0) return false;

  return block.some((line, index) => index > contentIndex && PRODUCT_CODE_PATTERN.test(line));
}

async function parseBlockToDrafts(
  block: string[],
  blockIndex: number,
  seriesReader: PreviewImportSeriesMatchReader,
): Promise<PreviewImportDraft[]> {
  if (collectContentLines(block).length > 1) return [];

  const storyIndex = block.findIndex((line) => isContentLine(line));
  const metadataIndexes = block
    .map((line, index) => ({ line, index }))
    .filter(({ line, index }) => index > storyIndex && PRODUCT_CODE_PATTERN.test(line))
    .map(({ index }) => index);

  if (storyIndex < 0 || metadataIndexes.length === 0) return [];

  const titleLines = extractTitleLines(block, storyIndex);
  const sourceTitle = normalizeTitle(titleLines.join(" "));
  if (!sourceTitle) return [];

  const metadataGroups = metadataIndexes.map((metadataIndex, index) =>
    collectMetadataGroup(
      block,
      metadataIndex,
      index > 0 ? metadataIndexes[index - 1] : storyIndex,
    ),
  );
  const contentLine = collectContentLine(block);

  if (hasGroupedIssueTitle(sourceTitle)) {
    return buildGroupedIssueDrafts({
      blockIndex,
      sourceTitle,
      metadataGroups,
      contentLine,
      seriesReader,
    });
  }

  const mainDraft = await buildDraft({
    draftId: createId(`draft-${blockIndex + 1}`),
    sourceTitle,
    metadataLines: metadataGroups[0] ?? [],
    contentLine,
    seriesReader,
    isVariant: false,
  });

  let variantCount = 0;
  const additionalDrafts = await Promise.all(
    metadataGroups.slice(1).map((metadataLines, index) => {
      const joined = metadataLines.join(" | ");
      const code = PRODUCT_CODE_PATTERN.exec(joined)?.[1] ?? "";
      const isVariant = deriveStandaloneVariant(metadataLines, metadataLines.length - 1, code);
      const variantIndex = variantCount;
      if (isVariant) variantCount += 1;

      return buildDraft({
        draftId: createId(`draft-${blockIndex + 1}-${isVariant ? `variant-${variantIndex + 1}` : `extra-${index + 1}`}`),
        sourceTitle,
        metadataLines,
        contentLine,
        seriesReader,
        isVariant,
        variantIndex,
        variantOfDraftId: isVariant ? mainDraft.id : undefined,
        baseValues: isVariant ? mainDraft.values : undefined,
        fallbackReleaseDate: isVariant ? mainDraft.values.releasedate : undefined,
      });
    }),
  );

  return [mainDraft, ...additionalDrafts];
}

async function buildGroupedIssueDrafts(input: {
  blockIndex: number;
  sourceTitle: string;
  metadataGroups: string[][];
  contentLine: string;
  seriesReader: PreviewImportSeriesMatchReader;
}) {
  const seriesTitle = stripTrailingIssueList(input.sourceTitle);
  const groups = input.metadataGroups.map((metadataLines, index) => {
    const joined = metadataLines.join(" | ");
    return {
      index,
      metadataLines,
      explicitNumber: deriveIssueNumberFromMetadataLines(metadataLines),
      issueCode: PRODUCT_CODE_PATTERN.exec(joined)?.[1] ?? "",
      isVariant: deriveStandaloneVariant(
        metadataLines,
        metadataLines.length - 1,
        PRODUCT_CODE_PATTERN.exec(joined)?.[1] ?? "",
      ),
    };
  });

  const mainGroups = groups.filter((group) => !group.isVariant);
  const variantGroups = groups.filter((group) => group.isVariant);
  const mainDrafts: PreviewImportDraft[] = [];
  const mainDraftByNumber = new Map<string, PreviewImportDraft>();

  for (const group of mainGroups) {
    const number = group.explicitNumber || extractTrailingIssueNumber(input.sourceTitle) || "1";
    const draft = await buildDraft({
      draftId: createId(`draft-${input.blockIndex + 1}-${number}`),
      sourceTitle: buildIssueSourceTitle(seriesTitle, number),
      metadataLines: group.metadataLines,
      contentLine: filterContentLineForIssueNumber(input.contentLine, number) || input.contentLine,
      seriesReader: input.seriesReader,
      isVariant: false,
      issueCodeHint: group.issueCode,
    });
    mainDrafts.push(draft);
    mainDraftByNumber.set(number, draft);
  }

  const variantCounts = new Map<string, number>();
  const variantDrafts: PreviewImportDraft[] = [];

  for (const group of variantGroups) {
    const number = group.explicitNumber || "";
    const parentDraft = mainDraftByNumber.get(number) || mainDrafts[0];
    if (!parentDraft) continue;

    const variantIndex = variantCounts.get(parentDraft.id) ?? 0;
    variantCounts.set(parentDraft.id, variantIndex + 1);

    const variantDraft = await buildDraft({
      draftId: createId(`draft-${input.blockIndex + 1}-variant-${number || variantIndex + 1}`),
      sourceTitle: buildIssueSourceTitle(seriesTitle, number || readTextValue(parentDraft.values.number)),
      metadataLines: group.metadataLines,
      contentLine:
        filterContentLineForIssueNumber(input.contentLine, number || readTextValue(parentDraft.values.number)) ||
        input.contentLine,
      seriesReader: input.seriesReader,
      isVariant: true,
      variantIndex,
      issueCodeHint: group.issueCode,
      variantOfDraftId: parentDraft.id,
      baseValues: parentDraft.values,
      fallbackReleaseDate: parentDraft.values.releasedate,
    });
    variantDrafts.push(variantDraft);
  }

  return [...mainDrafts, ...variantDrafts];
}

async function parseCodeAnchoredDrafts(
  lines: string[],
  seriesReader: PreviewImportSeriesMatchReader,
  existingDrafts: PreviewImportDraft[],
) {
  const existingCodes = new Set(
    existingDrafts
      .map((draft) => readTextValue(draft.issueCode))
      .filter(Boolean),
  );
  const codeIndexes = lines
    .flatMap((line, index) =>
      line === PAGE_BREAK_TOKEN
        ? []
        : Array.from(line.matchAll(new RegExp(PRODUCT_CODE_PATTERN.source, "g"))).map((match) => ({
            index,
            code: match[1] ?? "",
          })),
    )
    .filter((entry) => entry.code);

  const drafts: PreviewImportDraft[] = [];

  for (const { index, code } of codeIndexes) {
    if (existingCodes.has(code)) continue;

    const pageStart = findPageStart(lines, index);
    const pageEnd = findPageEnd(lines, index);
    const pageLines = lines.slice(pageStart, pageEnd);
    const previousCodeIndex =
      [...codeIndexes].reverse().find((entry) => entry.index < index && entry.index >= pageStart)?.index ??
      pageStart - 1;
    const shouldUsePreviousCodeAsBoundary =
      previousCodeIndex >= pageStart &&
      lines
        .slice(previousCodeIndex + 1, index)
        .some((line) => isContentLine(line) || /^.*\bInhalt:/i.test(line));
    const shouldUsePageStartAsBoundary =
      !shouldUsePreviousCodeAsBoundary &&
      collectContentLines(pageLines).length > 1 &&
      index - pageStart > 12;
    const windowStart = shouldUsePreviousCodeAsBoundary
      ? Math.max(pageStart, previousCodeIndex + 1, index - 12)
      : shouldUsePageStartAsBoundary
        ? pageStart
        : Math.max(pageStart, index - 12);
    const windowEnd = Math.min(pageEnd, index + 18);
    const windowLines = lines.slice(windowStart, windowEnd);
    const localCodeIndex = index - windowStart;
    const rawSourceTitle = deriveCodeAnchoredSourceTitle(windowLines, localCodeIndex, code);
    const groupedIssueNumber = hasGroupedIssueTitle(rawSourceTitle)
      ? deriveIssueNumberFromIssueCode(code)
      : "";
    const sourceTitle = hasGroupedIssueTitle(rawSourceTitle)
      ? buildIssueSourceTitle(
          extractSeriesTitleFromGroupedIssueTitle(rawSourceTitle),
          groupedIssueNumber || extractTrailingIssueNumber(rawSourceTitle),
        )
      : rawSourceTitle;

    const metadataLines = collectCodeMetadataWindow(windowLines, localCodeIndex);
    const rawContentLine = selectCodeAnchoredContentLine(windowLines, localCodeIndex, code);
    const contentDerivedSourceTitle = deriveCodeAnchoredSourceTitleFromContent(rawContentLine, code);
    const contentLine = groupedIssueNumber
      ? filterContentLineForIssueNumber(rawContentLine, groupedIssueNumber) || rawContentLine
      : rawContentLine;
    const resolvedSourceTitle = shouldPreferContentDerivedSourceTitle(
      sourceTitle,
      contentDerivedSourceTitle,
      code,
    )
      ? contentDerivedSourceTitle
      : sourceTitle;
    const draft = await buildDraft({
      draftId: createId(`code-draft-${code}`),
      sourceTitle: resolvedSourceTitle,
      metadataLines,
      contentLine,
      seriesReader,
      isVariant: deriveStandaloneVariant(windowLines, localCodeIndex, code),
      issueCodeHint: code,
    });

    draft.issueCode = code;
    applyDerivedIssueIdentity(draft, windowLines, localCodeIndex, code);

    drafts.push(draft);
  }

  return attachDerivedVariantParents(drafts);
}

async function buildDraft(input: {
  draftId: string;
  sourceTitle: string;
  metadataLines: string[];
  contentLine: string;
  seriesReader: PreviewImportSeriesMatchReader;
  isVariant: boolean;
  variantIndex?: number;
  issueCodeHint?: string;
  variantOfDraftId?: string;
  baseValues?: PreviewImportDraft["values"];
  fallbackReleaseDate?: string;
  isComicConPage?: boolean;
}): Promise<PreviewImportDraft> {
  const values = input.baseValues ? structuredClone(input.baseValues) : createEmptyIssueValues();
  const warnings: string[] = [];
  const rawContentLine = input.contentLine || "";
  const metadata = parseMetadataLines(input.metadataLines, input.fallbackReleaseDate, input.issueCodeHint);
  const effectiveCode = metadata.issueCode || input.issueCodeHint || "";
  const derivedIssueNumber = deriveIssueNumberFromIssueCode(effectiveCode);
  const filteredContent = derivedIssueNumber ? filterContentLineForIssueNumber(rawContentLine, derivedIssueNumber) : "";
  const effectiveContentLine = filteredContent || rawContentLine;
  const contentReference = parseContentReference(effectiveContentLine);
  const resolvedSourceTitle = resolveSourceTitleFromContent(
    input.sourceTitle,
    contentReference,
    effectiveCode,
  );
  const parsedTitle = splitTitleAndNumber(resolvedSourceTitle, derivedIssueNumber);

  values.series.publisher.name = "Panini - Marvel & Icon";
  values.series.publisher.us = false;
  values.series.title = parsedTitle.seriesTitle;
  values.series.volume = await resolveSeriesVolume(input.seriesReader, parsedTitle.seriesTitle, false);
  values.number =
    "deriveNumberFromIssueCode" in parsedTitle && parsedTitle.deriveNumberFromIssueCode && derivedIssueNumber
      ? derivedIssueNumber
      : parsedTitle.number;
  values.title = parsedTitle.title;
  values.format = metadata.format ?? values.format;

  if (/^KHMAOR/i.test(effectiveCode)) {
    values.series.publisher.name = "Hachette";
    values.series.title = "Marvel Origins";
    values.format = "Hardcover";
    if (derivedIssueNumber) {
      values.number = derivedIssueNumber;
    }
    const cleanSource = collapseDuplicatedTitlePhrase(resolvedSourceTitle);
    const m = new RegExp(
      String.raw`(?:Band\s+${values.number}:\s*)+([^:\n()]+?)(?:\s*\(\d{4}\)|\s+Band\s+\d+|KHMAOR|$)`,
      "i",
    ).exec(cleanSource);
    if (m && m[1]) {
      values.title = collapseDuplicatedTitlePhrase(normalizeTitle(m[1].replace(/\s+/g, " ").trim()));
    }
  } else if (/(?:POC|POCKET)/i.test(effectiveCode)) {
    values.format = "Softcover";
    values.number = "1";
    values.title = "";
    let cleanSeries = collapseDuplicatedTitlePhrase(resolvedSourceTitle)
      .replace(/–\s*([A-Za-z\s]+)\s*–\s*\1\s*–/i, "– $1 –")
      .replace(/([A-Za-z\s]+)\s*–\s*\1\s*–/i, "$1 –")
      .replace(/^(?:Panini\s+)?Pocket\s+Editionen?(?::\s*|\s+)/i, "")
      .replace(/\s*\(Panini\s+Pocket\s+Editionen?\)\s*$/i, "")
      .replace(/\s*–\s*/g, " – ")
      .replace(/\s+/g, " ")
      .trim();
    cleanSeries = normalizeTitle(cleanSeries);
    if (/Bruce\s+Banner/i.test(cleanSeries)) {
      cleanSeries = `${cleanSeries} (Panini Pocket Editionen)`;
    } else {
      cleanSeries = `${cleanSeries} (Panini Pocket Edition)`;
    }
    values.series.title = cleanSeries;
  } else if (/^DMAVIN/i.test(effectiveCode) || /\(Vintage\s+Edition\)/i.test(resolvedSourceTitle)) {
    values.format = "Heft";
    values.title = "";
    const baseSeries = parsedTitle.seriesTitle.replace(/\s*\(Vintage\s+Edition\)/i, "").trim();
    values.series.title = `${baseSeries} (Vintage Edition)`;
    values.series.volume = 1;
    values.number = "25";
  } else if (/^DMAANT/i.test(effectiveCode) || /Anthologie\b/i.test(resolvedSourceTitle)) {
    let anthTitle = "";
    const prefixMatch = /^([^:]+?)(?:\s+Collection\b.*)?:\s*Anthologie/i.exec(resolvedSourceTitle);
    if (prefixMatch?.[1]) {
      anthTitle = `${prefixMatch[1].trim()} Anthologie`;
    } else {
      const anthMatch = /(?:.*:\s*)?([^:]+Anthologie)/i.exec(resolvedSourceTitle);
      if (anthMatch?.[1] && anthMatch[1].trim().toLowerCase() !== "anthologie") {
        anthTitle = anthMatch[1].trim();
      } else {
        anthTitle = resolvedSourceTitle.replace(/:\s*Anthologie/i, " Anthologie");
      }
    }
    values.series.title = normalizeTitle(anthTitle);
    if (parsedTitle.title && !/Anthologie/i.test(parsedTitle.title)) {
      values.title = parsedTitle.title;
    } else {
      values.title = "";
    }
  } else if (/^DOS(?:MA|DC)?[0-9]+/i.test(effectiveCode)) {
    values.number = "1";
    values.title = "";
    values.series.title = normalizeTitle(resolvedSourceTitle).replace(/[:\-–—,\s]+$/, "");
  } else if (/^YDSTWS/i.test(effectiveCode)) {
    values.series.title = "Star Wars Sonderband";
    values.number = derivedIssueNumber || values.number;
    values.format = /H$/i.test(effectiveCode) ? "Hardcover" : "Softcover";
    const swTitle = parsedTitle.seriesTitle.replace(/^Star\s+Wars\s*[:\-–—]\s*/i, "").trim();
    values.title = collapseDuplicatedTitlePhrase(cleanTitleRest(swTitle || parsedTitle.title));
  } else if (/^YDSTWC/i.test(effectiveCode)) {
    values.series.volume = 2;
  } else if (/^D26PUN/i.test(effectiveCode)) {
    values.series.volume = 11;
  }

  if (/(?<=\d)C$/i.test(effectiveCode) || /H$/i.test(effectiveCode)) {
    values.format = "Hardcover";
  }

  const isHardcover = values.format === "Hardcover" || /(?:C|H)$/i.test(effectiveCode);
  const isComicCon =
    Boolean(input.isVariant) &&
    /COMIC\s*CON/i.test(input.metadataLines.join(" "));

  if (isComicCon) {
    const variantLetterMatch = /(?:Exklusiv-)?Variant\s+([A-Z])\b/i.exec(resolvedSourceTitle);
    if (variantLetterMatch?.[1]) {
      values.variant = variantLetterMatch[1].toUpperCase();
      values.addinfo = "Comic Con Stuttgart";
    } else {
      values.variant = "Comic Con Stuttgart";
    }
  } else if (isHardcover) {
    values.variant = extractExplicitVariantLabel(resolvedSourceTitle, input.metadataLines);
  } else {
    values.variant = input.isVariant ? deriveVariantLabel(input.variantIndex ?? 0) : "";
  }

  values.series.title = values.series.title
    .replace(/^\d{1,3}\s+(?=[A-Za-z])/, "")
    .replace(/\s+(?:Folgt|Cover folgt|Vorläufiges Cover)[!?.]*$/gi, "")
    .trim();

  if (/\s+Paperback$/i.test(values.series.title)) {
    values.series.title = values.series.title.replace(/\s+Paperback$/i, " (Paperback)");
  }
  if (/^Star\s+Wars\s+Comics:\s*Classic\s+Collection/i.test(values.series.title)) {
    values.series.title = values.series.title.replace(/^Star\s+Wars\s+Comics:\s*/i, "Star Wars ");
  }
  if (/^Spider-Man\s+Octo-Girl$/i.test(values.series.title)) {
    values.series.title = "Spider-Man - Octo-Girl";
  }

  if (
    /^(?:Folgt|Cover folgt|Vorläufiges Cover)[!?.]*$/i.test(values.title.trim()) ||
    /^Folgt!/i.test(values.title.trim())
  ) {
    values.title = "";
  }

  values.pages = metadata.pages ?? values.pages;
  values.price = metadata.price ?? values.price;
  values.currency = "EUR";
  values.releasedate = metadata.releaseDate ?? values.releasedate;
  values.limitation = metadata.limitation ?? values.limitation;
  if (input.isVariant) {
    values.stories = [];
  }

  if (!input.isVariant && contentReference) {
    const storyReferences = await Promise.all(
      contentReference.references.map(async (reference) => {
        let seriesTitle = reference.seriesTitle;
        let volume = await resolveSeriesVolume(input.seriesReader, seriesTitle, true);
        if (
          !seriesTitle.toLowerCase().startsWith("star wars:") &&
          (/star wars/i.test(input.sourceTitle) ||
            /star wars/i.test(input.issueCodeHint ?? "") ||
            /^YDS/i.test(input.issueCodeHint ?? ""))
        ) {
          const swTitle = `Star Wars: ${seriesTitle}`;
          const swMatches = await input.seriesReader.findUsSeriesByTitle?.(swTitle);
          if (swMatches && swMatches.length > 0) {
            seriesTitle = swTitle;
            volume = await resolveSeriesVolume(input.seriesReader, seriesTitle, true);
          }
        }
        return {
          ...reference,
          seriesTitle,
          volume,
        };
      }),
    );

    values.stories = storyReferences.map((reference, index) =>
      ensureFieldItemClientId({
        number: index + 1,
        title: "",
        addinfo: "",
        part: "",
        exclusive: false,
        parent: {
          issue: {
            series: {
              title: reference.seriesTitle,
              volume: reference.volume,
              publisher: {
                name: "",
              },
            },
            number: reference.issueNumber,
          },
          number: 0,
        },
      }),
    );
  } else if (!input.isVariant && shouldWarnForUnparsedContent(input.contentLine)) {
    warnings.push("Inhalt konnte nicht in Story-Referenzen umgewandelt werden");
  }

  if (!input.isVariant) {
    warnings.push(...readContentCompletenessWarnings(input.contentLine));
  }

  return {
    id: input.draftId,
    sourceTitle: resolvedSourceTitle,
    issueCode: metadata.issueCode,
    variantOfDraftId: input.variantOfDraftId ?? null,
    status: "pending",
    warnings,
    values,
  };
}

async function resolveSeriesVolume(
  seriesReader: PreviewImportSeriesMatchReader,
  title: string,
  us: boolean,
) {
  const normalizedTitle = normalizeLooseSearchValue(title);
  if (!normalizedTitle) return 1;

  let matches = us
    ? await (seriesReader.findUsSeriesByTitle?.(title) ?? Promise.resolve([]))
    : await seriesReader.findDeSeriesByTitle(title);

  if (matches.length === 0 && !us && /\s+Paperback$/i.test(title)) {
    const fallbackTitle = title.replace(/\s+Paperback$/i, " (Paperback)");
    matches = await seriesReader.findDeSeriesByTitle(fallbackTitle);
  }

  const highestVolume = matches.reduce((currentHighest, match) => {
    const nextVolume = Number(match.volume ?? 0);
    return Number.isFinite(nextVolume) && nextVolume > currentHighest ? nextVolume : currentHighest;
  }, 0);

  return highestVolume > 0 ? highestVolume : 1;
}

function deriveCodeAnchoredTitle(lines: string[], localCodeIndex: number) {
  const anchorIndex = lines.findIndex((line) => isContentLine(line) || isStoryLine(line));
  if (anchorIndex > localCodeIndex) {
    const titleLines = extractTitleLines(lines, anchorIndex);
    const title = normalizeTitle(titleLines.join(" "));
    if (title) return title;
  }

  const beforeCode = lines.slice(0, localCodeIndex).reverse();
  const titleLines: string[] = [];
  for (const line of beforeCode) {
    if (!looksLikeStandaloneTitleLine(line)) {
      if (titleLines.length > 0) break;
      continue;
    }
    titleLines.unshift(line);
    if (titleLines.length >= 4) break;
  }

  return normalizeTitle(titleLines.join(" "));
}

function deriveCodeAnchoredSourceTitle(lines: string[], localCodeIndex: number, fallbackCode: string) {
  return deriveCodeAnchoredTitle(lines, localCodeIndex) ||
    deriveLooseFallbackTitle(lines, localCodeIndex) ||
    fallbackCode;
}

function deriveLooseFallbackTitle(lines: string[], localCodeIndex: number) {
  const candidates = lines
    .slice(Math.max(0, localCodeIndex - 6), localCodeIndex)
    .filter((line) => !isNoiseLine(line))
    .filter((line) => !PRODUCT_CODE_PATTERN.test(line))
    .filter((line) => !DATE_PATTERN.test(line))
    .filter((line) => !PRICE_PATTERN.test(line))
    .filter((line) => !/^(\d+\s*S\.|Nr\.|BAND\s+\d+:)/i.test(line))
    .filter((line) => !isStoryLine(line))
    .filter((line) => !/^Zeichnungen\b/i.test(line))
    .filter((line) => !/^Inhalt:/i.test(line));

  const best = candidates
    .map((line) => ({
      line,
      score: scoreFallbackTitle(line),
    }))
    .sort((left, right) => right.score - left.score)[0];

  return normalizeTitle(best?.line || "");
}

function scoreFallbackTitle(line: string) {
  const tokens = line.split(/\s+/).filter(Boolean);
  const letters = line.replaceAll(TITLE_LETTER_PATTERN, "").length;
  const shortTokenPenalty = tokens.filter(
    (token) => token.replaceAll(TITLE_LETTER_PATTERN, "").length <= 2,
  ).length;
  return letters - shortTokenPenalty * 6;
}

function looksLikeStandaloneTitleLine(line: string) {
  if (!line || isNoiseLine(line)) return false;
  if (PRODUCT_CODE_PATTERN.test(line) || DATE_PATTERN.test(line) || PRICE_PATTERN.test(line)) return false;
  if (isProductCodeOnlyLine(line)) return false;
  if (isPromotionalTitleNoise(line)) return false;
  if (/^\d+\s*S\./i.test(line) || /^Nr\./i.test(line) || /^BAND\s+\d+:/i.test(line)) return false;
  if (isStoryLine(line) || /^Zeichnungen\b/i.test(line) || /^Inhalt:/i.test(line)) return false;
  if (/^©|^TM\b|ALL RIGHTS RESERVED/i.test(line)) return false;

  const tokens = line.split(/\s+/).filter(Boolean);
  const shortTokenRatio = tokens.length > 0
    ? tokens.filter((token) => token.replaceAll(TITLE_LETTER_PATTERN, "").length <= 2).length / tokens.length
    : 1;
  if (shortTokenRatio > 0.45) return false;

  const letters = line.replaceAll(TITLE_LETTER_PATTERN, "");
  if (letters.length < 4) return false;
  const upperRatio = letters.replaceAll(TITLE_UPPERCASE_PATTERN, "").length / letters.length;
  return upperRatio > 0.55;
}

function collectCodeMetadataWindow(lines: string[], localCodeIndex: number) {
  const collected = new Set<string>();
  for (
    let index = Math.max(0, localCodeIndex - 3);
    index <= Math.min(lines.length - 1, localCodeIndex + 3);
    index += 1
  ) {
    const line = lines[index] || "";
    if (!line) continue;
    if (looksLikeMetadataContextLine(line) || index === localCodeIndex) {
      collected.add(line);
    }
  }
  return Array.from(collected);
}

function deriveExplicitIssueNumber(lines: string[], localCodeIndex: number, issueCodeHint?: string) {
  const codePosition = readCodePosition(lines, localCodeIndex, issueCodeHint);
  const candidates: Array<{ number: string; distance: number; priority: number }> = [];

  for (
    let index = Math.max(0, localCodeIndex - 6);
    index <= Math.min(lines.length - 1, localCodeIndex + 3);
    index += 1
  ) {
    if (index === localCodeIndex) continue;
    const numbers = readIssueNumbersFromLine(lines[index] || "");
    if (numbers.length === 0) continue;

    if (numbers.length > codePosition && numbers[codePosition]) {
      candidates.push({
        number: numbers[codePosition] ?? "",
        distance: Math.abs(index - localCodeIndex),
        priority: 0,
      });
      continue;
    }

    if (numbers.length === 1 && numbers[0]) {
      candidates.push({
        number: numbers[0] ?? "",
        distance: Math.abs(index - localCodeIndex),
        priority: 1,
      });
    }
  }

  return candidates
    .sort((left, right) => left.priority - right.priority || left.distance - right.distance)[0]
    ?.number ?? "";
}

function readIssueNumbersFromLine(line: string) {
  return Array.from(line.matchAll(/Nr\.\s*(\d+[A-Z]?)/gi)).map((match) => match[1] ?? "");
}

function deriveBandTitle(lines: string[], localCodeIndex: number) {
  for (let index = localCodeIndex - 1; index >= Math.max(0, localCodeIndex - 5); index -= 1) {
    const bandTitle = extractBandTitle(lines[index] || "");
    if (!bandTitle) continue;

    const sameLineTitle = normalizeTitle(readTextValue(bandTitle).replaceAll(/\(\d{4}\)/g, ""));
    if (sameLineTitle) {
      const split = splitTitleAndNumber(sameLineTitle);
      return {
        seriesTitle: split.seriesTitle,
        number: split.number,
      };
    }
  }

  return null;
}

function applyDerivedIssueIdentity(
  draft: PreviewImportDraft,
  lines: string[],
  localCodeIndex: number,
  issueCodeHint?: string,
) {
  const issueCodeNumber = deriveIssueNumberFromIssueCode(issueCodeHint);
  const explicitNumber = issueCodeNumber && readTextValue(draft.values.number) === issueCodeNumber
    ? issueCodeNumber
    : hasGroupedIssueTitle(draft.sourceTitle)
      ? issueCodeNumber || deriveExplicitIssueNumber(lines, localCodeIndex, issueCodeHint)
      : deriveExplicitIssueNumber(lines, localCodeIndex, issueCodeHint);
  if (explicitNumber) {
    draft.values.number = explicitNumber;
    draft.values.series.title = stripTrailingIssueList(draft.values.series.title);
  }

  const bandTitle = deriveBandTitle(lines, localCodeIndex);
  if (!bandTitle) return;

  draft.values.series.title = bandTitle.seriesTitle;
  draft.values.number = bandTitle.number;
}

function deriveStandaloneVariant(lines: string[], localCodeIndex: number, code: string) {
  return isVariantIssueCode(code);
}

function attachDerivedVariantParents(drafts: PreviewImportDraft[]) {
  const mainByBaseCode = new Map<string, PreviewImportDraft>();
  const variantCounts = new Map<string, number>();

  for (const draft of drafts) {
    const issueCode = readTextValue(draft.issueCode);
    if (!issueCode || isVariantIssueCode(issueCode)) continue;
    mainByBaseCode.set(issueCode, draft);
  }

  for (const draft of drafts) {
    const issueCode = readTextValue(draft.issueCode);
    if (!issueCode || !isVariantIssueCode(issueCode)) continue;

    const parent = mainByBaseCode.get(readVariantBaseCode(issueCode));
    if (!parent) continue;

    draft.variantOfDraftId = parent.id;
    const isHardcover = draft.values.format === "Hardcover" || /(?:C|H)$/i.test(issueCode);

    if (draft.values.variant && draft.values.variant.includes("Comic Con")) {
      // Retain Comic Con variant label
    } else if (/V(\d+)$/i.test(issueCode)) {
      const vNum = Number.parseInt(issueCode.match(/V(\d+)$/i)?.[1] || "1", 10);
      draft.values.variant = deriveVariantLabel(vNum - 1);
    } else if (/CV\d*$/i.test(issueCode)) {
      draft.values.variant = "A";
    } else if (isHardcover) {
      draft.values.variant = extractExplicitVariantLabel(draft.sourceTitle, []) || "";
    } else if (!draft.values.variant || draft.values.variant === "A") {
      const nextIndex = variantCounts.get(parent.id) ?? 0;
      variantCounts.set(parent.id, nextIndex + 1);
      draft.values.variant = deriveVariantLabel(nextIndex);
    }
    if (parent.values.pages) {
      draft.values.pages = parent.values.pages;
    }
    if (parent.values.releasedate && (!draft.values.releasedate || draft.values.releasedate === "1900-01-01")) {
      draft.values.releasedate = parent.values.releasedate;
    }
    draft.values.number = readTextValue(parent.values.number);
    draft.values.series = structuredClone(parent.values.series);
    draft.values.title = readTextValue(parent.values.title);
    draft.values.stories = [];
  }

  return drafts;
}

function findPageStart(lines: string[], index: number) {
  for (let cursor = index; cursor >= 0; cursor -= 1) {
    if (lines[cursor] === PAGE_BREAK_TOKEN) return cursor + 1;
  }
  return 0;
}

function findPageEnd(lines: string[], index: number) {
  for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
    if (lines[cursor] === PAGE_BREAK_TOKEN) return cursor;
  }
  return lines.length;
}

function extractTitleLines(block: string[], storyIndex: number) {
  let start = storyIndex;
  while (start - 1 >= 0 && looksLikeBlockTitle(block[start - 1] || "")) {
    start -= 1;
  }

  const directTitleLines = block.slice(start, storyIndex).filter(looksLikeBlockTitle);
  if (directTitleLines.length > 0) return directTitleLines;

  return block.slice(0, storyIndex).filter(looksLikeBlockTitle).slice(-3);
}

function collectContentLine(lines: string[]) {
  const contentIndex = lines.findIndex((line) => isContentLine(line));
  if (contentIndex < 0) return "";

  const collected: string[] = [];
  for (let index = contentIndex; index < lines.length; index += 1) {
    const line = lines[index] || "";
    if (index > contentIndex && !shouldContinueContentCollection(collected.join(" "), line)) break;
    collected.push(index === contentIndex ? line : line.trim());
  }

  return collected.join(" ").replaceAll(/\s+/g, " ").trim();
}

function collectContentLines(lines: string[]) {
  const results: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (!isContentLine(lines[index] || "")) continue;

    const collected: string[] = [];
    for (let cursor = index; cursor < lines.length; cursor += 1) {
      const line = lines[cursor] || "";
      if (cursor > index && !shouldContinueContentCollection(collected.join(" "), line)) break;
      collected.push(cursor === index ? line : line.trim());
    }

    results.push(collected.join(" ").replaceAll(/\s+/g, " ").trim());
  }

  return results.filter(Boolean);
}

function selectCodeAnchoredContentLine(lines: string[], localCodeIndex: number, issueCode: string) {
  const contentLines = collectContentLines(lines);
  if (contentLines.length <= 1) return contentLines[0] || collectContentLine(lines);

  const codePosition = readCodePosition(lines, localCodeIndex, issueCode);
  const mappedIndex = Math.max(0, Math.min(contentLines.length - 1, contentLines.length - 1 - codePosition));
  return contentLines[mappedIndex] || contentLines[0] || "";
}

function deriveCodeAnchoredSourceTitleFromContent(contentLine: string, issueCode: string) {
  const contentReference = parseContentReference(contentLine);
  return deriveSourceTitleFromContentReference(contentReference, issueCode);
}

function shouldStopContentCollection(line: string) {
  return (
    /^Ausgabe\s+\d+/i.test(line) ||
    /^Story\b/i.test(line) ||
    /^Zeichnungen\b/i.test(line) ||
    looksLikeMetadataContextLine(line)
  );
}

function shouldContinueContentCollection(currentContent: string, nextLine: string) {
  if (shouldStopContentCollection(nextLine)) return false;

  const normalizedCurrent = normalizeStoryReferenceText(
    currentContent.replace(/^Inhalt:\s*/i, "").trim(),
  );
  const normalizedNext = normalizeStoryReferenceText(nextLine);

  if (!normalizedNext) return false;
  if (looksLikeNarrativeContentLine(normalizedNext)) return false;

  if (looksLikeMaterialContentContinuation(normalizedCurrent, normalizedNext)) return true;
  if (/[,:-]$/.test(normalizedCurrent)) return true;
  if (/\(\d{4}\)/.test(normalizedNext)) return true;
  if (/\b(?:Annual\s+\d+|\d+[A-Z]?(?:-\d+[A-Z]?)?)\b/i.test(normalizedNext)) return true;

  return false;
}

function looksLikeMaterialContentContinuation(currentContent: string, nextLine: string) {
  return /\bMaterial$/i.test(currentContent) && /^aus\b/i.test(nextLine);
}

function looksLikeNarrativeContentLine(value: string) {
  if (!value) return false;
  if (/^\d{4}\s+\S+/.test(value)) return true;

  if (/[.!?]$/.test(value) && !/\b\d+[A-Z]?(?:-\d+[A-Z]?)?\b/.test(value)) {
    return true;
  }

  const lower = ` ${value.toLocaleLowerCase("de-DE")} `;
  const sentenceLikeSignals = [
    " und ",
    " oder ",
    " aber ",
    " doch ",
    " als ",
    " wenn ",
    " dass ",
    " fantastische ",
    " neue abenteuer ",
    " heldin ",
  ];

  return (
    !/\d/.test(value) &&
    sentenceLikeSignals.some((signal) => lower.includes(signal))
  );
}

function collectMetadataGroup(block: string[], metadataIndex: number, lowerBound: number) {
  let start = metadataIndex;
  while (start - 1 > lowerBound && looksLikeMetadataContextLine(block[start - 1] || "")) {
    start -= 1;
  }

  if (
    start === metadataIndex &&
    start - 2 > lowerBound &&
    !looksLikeMetadataContextLine(block[start - 1] || "") &&
    looksLikeMetadataContextLine(block[start - 2] || "") &&
    !isHardMetadataBoundary(block[start - 1] || "")
  ) {
    start -= 2;
  }

  let end = metadataIndex;
  let sawReleaseDate = DATE_PATTERN.test(block[end] || "");
  while (end + 1 < block.length && looksLikeMetadataContextLine(block[end + 1] || "")) {
    if (sawReleaseDate) break;
    end += 1;
    sawReleaseDate = sawReleaseDate || DATE_PATTERN.test(block[end] || "");
  }

  return block.slice(start, end + 1);
}

function isHardMetadataBoundary(line: string) {
  return /^Ausgabe\s+\d+/i.test(line) || /^Story\b/i.test(line) || /^Inhalt:/i.test(line);
}
