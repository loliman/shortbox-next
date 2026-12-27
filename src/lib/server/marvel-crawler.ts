import "server-only";

import * as cheerio from "cheerio";
import { request } from "undici";
import type {
  CrawledCover,
  CrawledIndividual,
  CrawledIssue,
  CrawledSeries,
  CrawledStory,
  CrawlIssueOptions,
  PageTitleResolution,
  WikiPageInfo,
} from "./marvel-crawler-types";
import {
  addUniqueIndividual,
  buildIssuePageTitle,
  buildSeriesPageTitle,
  buildVariantLabelFromFileTitle,
  cleanVariantLabel,
  extractContainedIssueStoryTitleFromCaption,
  extractVariantEntriesFromWdsTabber,
  findStories,
  formatReleaseDate,
  h3BlockValueText,
  infoboxTopImageFileTitle,
  infoboxTopImageUrl,
  infoboxValueText,
  inlineLabelValueText,
  matchesResolvedPageTitleCandidate,
  nextUntilH2Nodes,
  normalizeImageUrl,
  normalizeLower,
  normalizeWikiTitleForComparison,
  parseAppearancesForStory,
  parseArcsFromPartOf,
  parseContainedIssuesFromGallery,
  parseIssueLevelIndividuals,
  parseLegacyNumber,
  parsePrice,
  parseStoryIndividualsFromBlock,
  parseStoryReprintOfFromBlock,
  parseYearRange,
  shouldExcludeVariant,
  ws,
} from "./marvel-crawler-parse";

export type {
  CrawledAppearance,
  CrawledArc,
  CrawledCover,
  CrawledIndividual,
  CrawledIssue,
  CrawledIssueReference,
  CrawledSeries,
  CrawledStory,
  CrawledStoryReference,
} from "./marvel-crawler-types";

/* ==================
 * Internal constants
 * ================== */

const WIKI_BASE = "https://marvel.fandom.com";
const API = `${WIKI_BASE}/api.php`;
const USER_AGENT = "shortbox-crawler/1.1 (+https://shortbox.de)";
const seriesCache = new Map<string, Promise<CrawledSeries>>();
const pageTitleResolutionCache = new Map<string, Promise<PageTitleResolution>>();
const HTTP_MAX_ATTEMPTS = 2;
const HTTP_RETRY_DELAY_MS = 2500;
const RETRYABLE_HTTP_STATUS_CODES = new Set([429, 500, 502, 503, 504, 520, 522, 524]);
const RETRYABLE_HTTP_ERROR_CODES = new Set([
  "ECONNABORTED",
  "ECONNREFUSED",
  "ECONNRESET",
  "EAI_AGAIN",
  "ENOTFOUND",
  "ETIMEDOUT",
  "UND_ERR_BODY_TIMEOUT",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_SOCKET",
]);

interface MediaWikiPageEntry {
  pageid?: number;
  title?: string;
  lastrevid?: number;
  missing?: boolean;
  imageinfo?: Array<{ url?: string }>;
}

interface MediaWikiApiResponse {
  query?: {
    normalized?: Array<{ from?: string; to?: string }>;
    redirects?: Array<{ from?: string; to?: string }>;
    search?: Array<{ title?: string }>;
    pages?: MediaWikiPageEntry[];
    categorymembers?: Array<{ title?: string }>;
  };
  parse?: {
    text?: string;
  };
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorCode(error: unknown): string {
  if (!error || typeof error !== "object") return "";
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : "";
}

function isRetryableHttpStatus(statusCode: number): boolean {
  return RETRYABLE_HTTP_STATUS_CODES.has(statusCode);
}

function isRetryableRequestError(error: unknown): boolean {
  return RETRYABLE_HTTP_ERROR_CODES.has(getErrorCode(error));
}

async function requestTextWithRetry(
  url: string,
  headers: Record<string, string>,
): Promise<{ statusCode: number; text: string }> {
  let lastError: unknown;

  for (let attempt = 0; attempt < HTTP_MAX_ATTEMPTS; attempt += 1) {
    try {
      const res = await request(url, { headers });
      const text = await res.body.text();

      if (attempt + 1 < HTTP_MAX_ATTEMPTS && isRetryableHttpStatus(res.statusCode)) {
        await wait(HTTP_RETRY_DELAY_MS);
        continue;
      }

      return { statusCode: res.statusCode, text };
    } catch (error) {
      lastError = error;
      if (attempt + 1 < HTTP_MAX_ATTEMPTS && isRetryableRequestError(error)) {
        await wait(HTTP_RETRY_DELAY_MS);
        continue;
      }
      throw error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`Request failed for ${url}`);
}

async function apiGet(params: Record<string, string>): Promise<MediaWikiApiResponse> {
  const qs = new URLSearchParams({ format: "json", formatversion: "2", ...params });
  const url = `${API}?${qs.toString()}`;

  const { statusCode, text } = await requestTextWithRetry(url, { "user-agent": USER_AGENT });

  if (statusCode < 200 || statusCode >= 300) {
    throw new Error(`API ${statusCode} for ${url}\n${text.slice(0, 500)}`);
  }
  return JSON.parse(text) as MediaWikiApiResponse;
}

async function searchResolvedPageTitle(requestedPageTitle: string): Promise<string> {
  const data = await apiGet({
    action: "query",
    list: "search",
    srsearch: requestedPageTitle,
    srwhat: "title",
    srlimit: "10",
  });

  const results = Array.isArray(data?.query?.search) ? data.query.search : [];
  for (const result of results) {
    const candidateTitle = ws(typeof result?.title === "string" ? result.title : "");
    if (!candidateTitle) continue;
    if (matchesResolvedPageTitleCandidate(requestedPageTitle, candidateTitle)) {
      return candidateTitle;
    }
  }

  throw new Error(`No parse.text for page "${requestedPageTitle}"`);
}

async function resolvePageTitle(
  pageTitle: string,
  providedResolution?: PageTitleResolution,
): Promise<PageTitleResolution> {
  const requestedPageTitle = ws(pageTitle);
  if (
    providedResolution?.resolvedPageTitle &&
    normalizeWikiTitleForComparison(providedResolution.requestedPageTitle) ===
      normalizeWikiTitleForComparison(requestedPageTitle) &&
    typeof providedResolution.wikiPageId === "number"
  ) {
    return {
      requestedPageTitle,
      resolvedPageTitle: ws(providedResolution.resolvedPageTitle),
      wikiPageId: providedResolution.wikiPageId,
      wikiRevId: providedResolution.wikiRevId,
    };
  }

  const cached = pageTitleResolutionCache.get(requestedPageTitle);
  if (cached) return cached;

  const pending = (async (): Promise<PageTitleResolution> => {
    try {
      const probe = await apiGet({
        action: "query",
        prop: "info",
        redirects: "1",
        titles: requestedPageTitle,
      });
      const pages = probe?.query?.pages || [];
      const page = Array.isArray(pages) ? pages[0] : null;
      if (page && !page.missing) {
        return {
          requestedPageTitle,
          resolvedPageTitle: ws(page.title || requestedPageTitle),
          wikiPageId: typeof page.pageid === "number" ? page.pageid : undefined,
          wikiRevId: typeof page.lastrevid === "number" ? page.lastrevid : undefined,
        };
      }
    } catch {
      // fall through to exact not found
    }

    const searchedTitle = await searchResolvedPageTitle(requestedPageTitle);
    try {
      const probe = await apiGet({
        action: "query",
        prop: "info",
        redirects: "1",
        titles: searchedTitle,
      });
      const pages = probe?.query?.pages || [];
      const page = Array.isArray(pages) ? pages[0] : null;
      if (page && !page.missing) {
        return {
          requestedPageTitle,
          resolvedPageTitle: ws(page.title || searchedTitle),
          wikiPageId: typeof page.pageid === "number" ? page.pageid : undefined,
          wikiRevId: typeof page.lastrevid === "number" ? page.lastrevid : undefined,
        };
      }
    } catch {
      // ignore metadata lookup failure after search match
    }

    return {
      requestedPageTitle,
      resolvedPageTitle: searchedTitle,
    };
  })();

  pageTitleResolutionCache.set(requestedPageTitle, pending);
  try {
    return await pending;
  } catch (error) {
    pageTitleResolutionCache.delete(requestedPageTitle);
    throw error;
  }
}

async function loadParsedHtml(pageTitle: string): Promise<string | null> {
  const data = await apiGet({
    action: "parse",
    page: pageTitle,
    prop: "text|sections",
  });

  return data?.parse?.text ? String(data.parse.text) : null;
}

async function parsePageHtmlByTitle(
  pageTitle: string,
  pageTitleResolution?: PageTitleResolution,
): Promise<cheerio.CheerioAPI> {
  const resolvedPage = await resolvePageTitle(pageTitle, pageTitleResolution);
  const resolvedHtml = await loadParsedHtml(resolvedPage.resolvedPageTitle);

  if (!resolvedHtml) throw new Error(`No parse.text for page "${resolvedPage.resolvedPageTitle}"`);
  return cheerio.load(resolvedHtml);
}

/* ====================
 * Variants / alt covers
 * ==================== */

async function getImageOriginalUrls(fileTitles: string[]): Promise<Map<string, string>> {
  const uniqueTitles = Array.from(new Set(fileTitles.filter(Boolean)));
  if (uniqueTitles.length === 0) return new Map();

  const data = await apiGet({
    action: "query",
    prop: "imageinfo",
    titles: uniqueTitles.join("|"),
    iiprop: "url",
  });

  const pages = data?.query?.pages || [];
  const result = new Map<string, string>();
  for (const page of pages) {
    const title = ws(page?.title || "");
    const url = normalizeImageUrl(page?.imageinfo?.[0]?.url);
    if (!title || !url) continue;

    const normalizedTitle = title.replaceAll("_", " ");
    result.set(title, String(url));
    result.set(normalizedTitle, String(url));
    result.set(normalizedTitle.replaceAll(" ", "_"), String(url));
  }
  return result;
}

async function getIssueCategoryImageFileTitles(pageTitle: string): Promise<string[]> {
  const data = await apiGet({
    action: "query",
    list: "categorymembers",
    cmtitle: `Category:${pageTitle}/Images`,
    cmtype: "file",
    cmlimit: "max",
  });

  const members = data?.query?.categorymembers || [];
  return Array.from(
    new Set(
      members
        .map((member) => ws(typeof member?.title === "string" ? member.title : ""))
        .filter((title: string) => title.startsWith("File:")),
    ),
  );
}

async function parseAlternateCoversFromImageCategory(
  pageTitle: string,
  base: {
    seriesTitle: string;
    seriesVolume: number;
    issueNumber: string;
    legacyNumber?: string;
    releasedate: string;
    price: number;
    currency: string;
    issueIndividuals: CrawledIndividual[];
  },
): Promise<CrawledIssue[]> {
  const fileTitles = await getIssueCategoryImageFileTitles(pageTitle);
  if (fileTitles.length === 0) return [];

  const coverFileTitles = fileTitles.filter((fileTitle) => {
    const normalized = ws(fileTitle).replace(/^File:/i, "");
    if (/ from /i.test(normalized)) return false;
    return normalizeLower(normalized).startsWith(normalizeLower(pageTitle));
  });

  const variantFileTitles = coverFileTitles.filter((fileTitle) => {
    const label = cleanVariantLabel(buildVariantLabelFromFileTitle(pageTitle, fileTitle).replaceAll("_", " "));
    return label.length > 0 && !shouldExcludeVariant(fileTitle, label);
  });

  if (variantFileTitles.length === 0) return [];

  const imageUrlMap = await getImageOriginalUrls(variantFileTitles);
  const variants: CrawledIssue[] = [];

  for (const fileTitle of variantFileTitles) {
    const originalUrl = imageUrlMap.get(fileTitle);
    if (!originalUrl) continue;
    const variant = cleanVariantLabel(buildVariantLabelFromFileTitle(pageTitle, fileTitle).replaceAll("_", " "));
    if (!variant) continue;

    variants.push({
      number: base.issueNumber,
      legacyNumber: base.legacyNumber,
      variant,
      releasedate: formatReleaseDate(base.releasedate),
      price: base.price,
      currency: base.currency,
      series: {
        title: base.seriesTitle,
        volume: base.seriesVolume,
      },
      cover: { number: variants.length + 1, url: originalUrl, individuals: [] },
      stories: [],
      individuals: [...base.issueIndividuals],
      arcs: [],
      variants: [],
    });
  }

  return variants;
}

function getSeriesCacheKey(title: string, volume: number): string {
  return `${normalizeLower(title)}::${volume}`;
}

async function buildVariantIssuesFromEntries(
  entries: Array<{ fileTitle: string; artists: string[]; variant: string }>,
  base: {
    seriesTitle: string;
    seriesVolume: number;
    issueNumber: string;
    legacyNumber?: string;
    releasedate: string;
    price: number;
    currency: string;
    issueIndividuals: CrawledIndividual[];
  },
): Promise<CrawledIssue[]> {
  const variants: CrawledIssue[] = [];
  const imageUrlMap = await getImageOriginalUrls(entries.map((entry) => entry.fileTitle));

  for (let idx = 0; idx < entries.length; idx++) {
    const entry = entries[idx];
    const originalUrl = imageUrlMap.get(entry.fileTitle);
    if (!originalUrl) continue;

    const coverIndividuals: CrawledIndividual[] = [];
    for (const artist of entry.artists) addUniqueIndividual(coverIndividuals, artist, "coverArtist");

    variants.push({
      number: base.issueNumber,
      legacyNumber: base.legacyNumber,
      variant: entry.variant,
      releasedate: formatReleaseDate(base.releasedate),
      price: base.price,
      currency: base.currency,
      series: {
        title: base.seriesTitle,
        volume: base.seriesVolume,
      },
      cover: { number: idx + 1, url: originalUrl, individuals: coverIndividuals },
      stories: [],
      individuals: [...base.issueIndividuals],
      arcs: [],
      variants: [],
    });
  }

  return variants;
}

async function parseAlternateCoversAsVariantIssues(
  $: cheerio.CheerioAPI,
  pageTitle: string,
  base: {
    seriesTitle: string;
    seriesVolume: number;
    issueNumber: string;
    legacyNumber?: string;
    releasedate: string;
    price: number;
    currency: string;
    issueIndividuals: CrawledIndividual[];
  },
): Promise<CrawledIssue[]> {
  const entries = extractVariantEntriesFromWdsTabber($);
  if (entries.length === 0) return parseAlternateCoversFromImageCategory(pageTitle, base);
  return buildVariantIssuesFromEntries(entries, base);
}

/* ==================
 * Public: crawlSeries
 * ================== */

export async function crawlSeries(title: string, volume: number): Promise<CrawledSeries> {
  const cacheKey = getSeriesCacheKey(title, volume);
  const cached = seriesCache.get(cacheKey);
  if (cached) return cached;

  const pending = (async (): Promise<CrawledSeries> => {
    const seriesPageTitle = buildSeriesPageTitle(title, volume);
    const seriesPageResolution = await resolvePageTitle(seriesPageTitle);
    const $ = await parsePageHtmlByTitle(seriesPageTitle, seriesPageResolution);

    const publisher =
      h3BlockValueText($, "Publisher") ??
      infoboxValueText($, "Publisher") ??
      inlineLabelValueText($, "Publisher") ??
      "";

    const publicationDate =
      h3BlockValueText($, "Publication Date") ??
      infoboxValueText($, "Publication Date") ??
      inlineLabelValueText($, "Publication Date");
    const genre =
      h3BlockValueText($, "Genre") ??
      infoboxValueText($, "Genre") ??
      inlineLabelValueText($, "Genre") ??
      "";

    const { startyear, endyear } = parseYearRange(publicationDate);

    return {
      title,
      volume,
      startyear,
      endyear,
      publisherName: publisher,
      genre,
      wikiPageId: seriesPageResolution.wikiPageId,
      wikiTitle: seriesPageResolution.resolvedPageTitle,
      wikiRevId: seriesPageResolution.wikiRevId,
    };
  })();

  seriesCache.set(cacheKey, pending);
  try {
    return await pending;
  } catch (error) {
    seriesCache.delete(cacheKey);
    throw error;
  }
}

/* =================
 * Public: crawlIssue
 * ================= */

export async function crawlIssue(
  seriesTitle: string,
  volume: number,
  number: string,
  options?: CrawlIssueOptions,
): Promise<CrawledIssue> {
  const issuePageTitle = buildIssuePageTitle(seriesTitle, volume, number);
  const issuePageResolution = await resolvePageTitle(issuePageTitle, options?.pageTitleResolution);
  const $ = await parsePageHtmlByTitle(issuePageTitle, issuePageResolution);
  const collectedIssues = parseContainedIssuesFromGallery($);

  const releasedate =
    h3BlockValueText($, "Release Date") ??
    infoboxValueText($, "Release Date") ??
    h3BlockValueText($, "Cover Date") ??
    infoboxValueText($, "Cover Date") ??
    "";
  const legacyNumber = parseLegacyNumber($) ?? undefined;

  const rawPrice =
    h3BlockValueText($, "Original Price") ??
    h3BlockValueText($, "Price") ??
    infoboxValueText($, "Original Price") ??
    infoboxValueText($, "Price");

  const { price, currency } = parsePrice(rawPrice);

  const coverFileTitle = infoboxTopImageFileTitle($);
  const coverUrlMap = coverFileTitle ? await getImageOriginalUrls([coverFileTitle]) : new Map<string, string>();
  const coverUrl =
    (coverFileTitle ? coverUrlMap.get(coverFileTitle) : null) ??
    infoboxTopImageUrl($) ??
    "";

  let seriesMeta: CrawledSeries | null = null;
  try {
    seriesMeta = await crawlSeries(seriesTitle, volume);
  } catch {
    seriesMeta = null;
  }

  const individuals = parseIssueLevelIndividuals($);
  const issueIndividuals = individuals.filter((individual) => individual.type !== "ARTIST");
  const arcs = parseArcsFromPartOf($);

  const storyKeys = findStories($);
  const stories: CrawledStory[] = storyKeys.map((sk) => {
    const nodes = nextUntilH2Nodes(sk.h2El);
    const fragment = nodes.map((n) => $.html(n)).join("");

    const storyIndividuals = parseStoryIndividualsFromBlock(fragment);
    const reprintOf = parseStoryReprintOfFromBlock(fragment);
    const appearances = parseAppearancesForStory($, sk);

    return {
      number: sk.number,
      title: sk.title,
      reprintOf,
      individuals: reprintOf ? [] : storyIndividuals,
      appearances: reprintOf ? [] : appearances,
    };
  });

  const variantIssues = await parseAlternateCoversAsVariantIssues($, issuePageResolution.resolvedPageTitle, {
    seriesTitle,
    seriesVolume: volume,
    issueNumber: number,
    legacyNumber,
    releasedate,
    price,
    currency,
    issueIndividuals,
  });

  const cover: CrawledCover = {
    number: 1,
    url: coverUrl,
    individuals: individuals.filter((i) => i.type === "ARTIST"),
  };

  return {
    number,
    legacyNumber,
    releasedate: formatReleaseDate(releasedate),
    price,
    currency,
    series: {
      title: seriesMeta?.title ?? seriesTitle,
      volume: seriesMeta?.volume ?? volume,
      startyear: seriesMeta?.startyear,
      endyear: seriesMeta?.endyear,
      genre: seriesMeta?.genre,
      publisher: seriesMeta?.publisherName
        ? { name: seriesMeta.publisherName }
        : undefined,
    },
    cover,
    stories,
    variants: variantIssues,
    individuals: issueIndividuals,
    arcs,
    collectedIssues,
    containedIssues: collectedIssues,
    wikiPageId: issuePageResolution.wikiPageId,
    wikiTitle: issuePageResolution.resolvedPageTitle,
    wikiRevId: issuePageResolution.wikiRevId,
  };
}

const WIKI_BATCH_LIMIT = 50;

/**
 * Queries MediaWiki `prop=info` for up to 50 titles per HTTP request,
 * following redirects and resolving normalized titles back to the caller's keys.
 */
export async function fetchWikiPageInfosByTitles(
  titles: string[],
): Promise<Map<string, WikiPageInfo>> {
  const result = new Map<string, WikiPageInfo>();
  const uniqueTitles = Array.from(new Set(titles.map((t) => ws(t)).filter(Boolean)));

  for (let i = 0; i < uniqueTitles.length; i += WIKI_BATCH_LIMIT) {
    const chunk = uniqueTitles.slice(i, i + WIKI_BATCH_LIMIT);
    const data = await apiGet({
      action: "query",
      prop: "info",
      redirects: "1",
      titles: chunk.join("|"),
    });

    const normalizedMap = new Map<string, string>();
    for (const norm of data?.query?.normalized ?? []) {
      if (norm.from && norm.to) normalizedMap.set(norm.from, norm.to);
    }

    const redirectMap = new Map<string, string>();
    for (const redir of data?.query?.redirects ?? []) {
      if (redir.from && redir.to) redirectMap.set(redir.from, redir.to);
    }

    const pagesByTitle = new Map<string, MediaWikiPageEntry>();
    for (const page of data?.query?.pages ?? []) {
      if (page.title) pagesByTitle.set(page.title, page);
    }

    for (const requested of chunk) {
      let current = normalizedMap.get(requested) ?? requested;
      const visited = new Set<string>();
      let redirected = false;
      while (redirectMap.has(current) && !visited.has(current)) {
        visited.add(current);
        current = redirectMap.get(current)!;
        redirected = true;
      }

      const page = pagesByTitle.get(current);
      if (!page || page.missing) {
        result.set(requested, {
          requestedTitle: requested,
          title: current,
          missing: true,
          redirected,
        });
      } else {
        result.set(requested, {
          requestedTitle: requested,
          pageId: typeof page.pageid === "number" ? page.pageid : undefined,
          title: page.title ? ws(page.title) : current,
          revId: typeof page.lastrevid === "number" ? page.lastrevid : undefined,
          missing: false,
          redirected,
        });
      }
    }
  }

  return result;
}

/**
 * Queries MediaWiki `prop=info` for up to 50 known page IDs per HTTP request.
 */
export async function fetchWikiPageInfosByIds(
  pageIds: number[],
): Promise<Map<number, WikiPageInfo>> {
  const result = new Map<number, WikiPageInfo>();
  const uniqueIds = Array.from(
    new Set(pageIds.filter((id) => Number.isInteger(id) && id > 0)),
  );

  for (let i = 0; i < uniqueIds.length; i += WIKI_BATCH_LIMIT) {
    const chunk = uniqueIds.slice(i, i + WIKI_BATCH_LIMIT);
    const data = await apiGet({
      action: "query",
      prop: "info",
      pageids: chunk.join("|"),
    });

    for (const page of data?.query?.pages ?? []) {
      if (typeof page.pageid !== "number") continue;
      const isMissing = Boolean(page.missing);
      result.set(page.pageid, {
        pageId: page.pageid,
        title: page.title ? ws(page.title) : undefined,
        revId: typeof page.lastrevid === "number" ? page.lastrevid : undefined,
        missing: isMissing,
        redirected: false,
      });
    }
  }

  return result;
}

export class MarvelCrawlerService {
  async crawlSeries(title: string, volume: number): Promise<CrawledSeries> {
    return crawlSeries(title, volume);
  }

  async crawlIssue(title: string, volume: number, number: string, options?: CrawlIssueOptions): Promise<CrawledIssue> {
    return crawlIssue(title, volume, number, options);
  }

  async resolveIssuePageInfo(title: string, volume: number, number: string): Promise<WikiPageInfo | null> {
    const issuePageTitle = buildIssuePageTitle(title, volume, number);
    try {
      const resolution = await resolvePageTitle(issuePageTitle);
      return {
        requestedTitle: resolution.requestedPageTitle,
        pageId: resolution.wikiPageId,
        title: resolution.resolvedPageTitle,
        revId: resolution.wikiRevId,
        missing: false,
        redirected:
          normalizeWikiTitleForComparison(resolution.requestedPageTitle) !==
          normalizeWikiTitleForComparison(resolution.resolvedPageTitle),
      };
    } catch {
      return null;
    }
  }

  async fetchPageInfosByTitles(titles: string[]): Promise<Map<string, WikiPageInfo>> {
    return fetchWikiPageInfosByTitles(titles);
  }

  async fetchPageInfosByIds(pageIds: number[]): Promise<Map<number, WikiPageInfo>> {
    return fetchWikiPageInfosByIds(pageIds);
  }
}

export const __testables = {
  extractContainedIssueStoryTitleFromCaption,
};
