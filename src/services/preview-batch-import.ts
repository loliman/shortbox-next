import type {
  PreviewImportDraft,
  PreviewImportQueue,
  StagedDraftStatus,
  StagedPreviewDraft,
  StagedPreviewImport,
} from "../types/preview-import";
import { classifyDraftForMarvelScope } from "./preview-marvel-filter";
import { extractExplicitVariantLabel, parsePreviewImportQueue } from "./preview-import-parser";
import {
  readStagedPreviewImport,
  saveStagedPreviewImport,
} from "../lib/server/preview-import-session";
import {
  readDeSeriesByTitle,
  readUsSeriesByTitle,
  findDeSeriesForBatchImport,
  checkDeIssueExists,
} from "../lib/read/preview-import-read";
import { extractTextFromPdfBuffer } from "../lib/server/pdf-text-extract";
import { extractPdfLayoutFromBuffer } from "../lib/server/pdf-layout-extract";

export interface PreviewSeriesIssueMatcher {
  findDeSeries(
    title: string,
    volume?: number
  ): Promise<{ id: string | number; title: string; volume: number; publisherName: string } | null>;
  issueExists(seriesId: string | number, number: string, format?: string, variant?: string): Promise<boolean>;
}

export interface BuildStagedImportOptions {
  queue: PreviewImportQueue;
  previewNumber: number;
  sourceUrl?: string;
  matcher: PreviewSeriesIssueMatcher;
}

export async function buildStagedPreviewImport(
  options: BuildStagedImportOptions
): Promise<StagedPreviewImport> {
  const { queue, previewNumber, sourceUrl, matcher } = options;

  const stagedDrafts: StagedPreviewDraft[] = [];
  let readyCount = 0;
  let newSeriesCount = 0;
  let duplicateCount = 0;
  let inScopeDrafts = 0;

  for (const draft of queue.drafts) {
    const classification = classifyDraftForMarvelScope(draft);
    const inScope = classification.inScope;
    if (inScope) inScopeDrafts += 1;

    const seriesTitle = draft.values.series.title.trim();
    const draftVolume = Number(draft.values.series.volume || 1);
    const isVariant = Boolean(draft.variantOfDraftId || draft.values.variant);
    const existingSeries = seriesTitle ? await matcher.findDeSeries(seriesTitle, draftVolume) : null;
    const format = draft.values.format;
    const variantLabel = draft.values.variant;

    let status: StagedDraftStatus = "READY";
    let statusMessage = "";
    let selected = inScope;

    const publisherName =
      existingSeries?.publisherName ||
      (classification.category === "star_wars"
        ? "Panini - Star Wars & Generation"
        : inScope
          ? "Panini - Marvel & Icon"
          : "Panini Comics");

    let matchedSeries = existingSeries;
    let isNewSeries = !existingSeries;
    let finalVolume = existingSeries?.volume ?? draftVolume;

    if (existingSeries && draftVolume > existingSeries.volume) {
      matchedSeries = null;
      isNewSeries = true;
      finalVolume = draftVolume;
    }

    if (matchedSeries) {
      const alreadyExists = await matcher.issueExists(
        matchedSeries.id,
        draft.values.number,
        format,
        variantLabel
      );
      if (alreadyExists) {
        status = "DUPLICATE";
        selected = false;
        duplicateCount += 1;
        const formatInfo = format ? ` (${format}${variantLabel ? ` ${variantLabel}` : ""})` : "";
        statusMessage = `Ausgabe #${draft.values.number}${formatInfo} existiert bereits in ${matchedSeries.title}`;
      } else {
        status = "READY";
        if (inScope) readyCount += 1;
      }
    } else {
      status = "NEW_SERIES";
      if (inScope) newSeriesCount += 1;
      statusMessage = "Serie existiert noch nicht in der Datenbank (wird neu angelegt)";
    }

    const storiesCount = draft.values.stories?.length || 0;
    const storiesSummary = draft.values.stories
      ?.map((s) => {
        const p = (s as { parent?: { issue?: { series?: { title?: string }; number?: string } } })?.parent?.issue;
        return p?.series?.title && p?.number ? `${p.series.title} #${p.number}` : "";
      })
      .filter(Boolean)
      .slice(0, 3)
      .join(", ");

    stagedDrafts.push({
      id: draft.id,
      sourceTitle: draft.sourceTitle,
      issueCode: draft.issueCode,
      category: classification.category,
      inScope,
      selected,
      status,
      statusMessage,
      isVariant,
      parentDraftId: draft.variantOfDraftId ?? null,
      series: {
        id: matchedSeries?.id ?? null,
        title: matchedSeries?.title ?? (existingSeries?.title ?? seriesTitle),
        volume: finalVolume,
        isNew: isNewSeries,
        publisherName,
      },
      issue: {
        number: draft.values.number,
        title: draft.values.title,
        format: draft.values.format,
        variant: draft.values.variant,
        releasedate: draft.values.releasedate,
        pages: draft.values.pages,
        price: draft.values.price ? parseFloat(draft.values.price.replace(",", ".")) : undefined,
        currency: draft.values.currency || "EUR",
        limitation: draft.values.limitation,
        addinfo: draft.values.addinfo,
        storiesCount,
        storiesSummary: storiesSummary ? `${storiesSummary}${storiesCount > 3 ? "..." : ""}` : undefined,
      },
      rawDraft: draft,
    });
  }

  const now = new Date().toISOString();
  return {
    id: `pv-${previewNumber}`,
    previewNumber,
    title: `Panini Vorschau ${previewNumber}`,
    sourceUrl,
    fileName: queue.fileName,
    status: "PENDING_REVIEW",
    createdAt: now,
    updatedAt: now,
    totalDrafts: stagedDrafts.length,
    inScopeDrafts,
    readyCount,
    newSeriesCount,
    duplicateCount,
    drafts: stagedDrafts,
  };
}

export async function syncStagedImportWithDatabase(
  staged: StagedPreviewImport,
  matcher: PreviewSeriesIssueMatcher
): Promise<void> {
  let readyCount = 0;
  let newSeriesCount = 0;
  let duplicateCount = 0;

  const seriesCache = new Map<
    string,
    { id: string | number; title: string; volume: number; publisherName: string } | null
  >();

  for (const draft of staged.drafts) {
    // Sanitize leftover "A" from previous parser bug on Hardcovers
    const isHardcover =
      draft.issue.format === "Hardcover" ||
      draft.rawDraft?.values?.format === "Hardcover" ||
      /C$/i.test(draft.issueCode || "");

    if (isHardcover && (draft.issue.variant === "A" || draft.rawDraft?.values?.variant === "A")) {
      const explicit = extractExplicitVariantLabel(draft.sourceTitle, draft.rawDraft?.warnings || []);
      draft.issue.variant = explicit;
      if (draft.rawDraft?.values) {
        draft.rawDraft.values.variant = explicit;
      }
    }

    if (draft.status === "COMMITTED") {
      draft.selected = false;
      continue;
    }

    const seriesTitle = (draft.series.title || draft.rawDraft.values.series.title || "").trim();
    const draftVolume = Number(draft.rawDraft?.values?.series?.volume || draft.series?.volume || 1);
    const cacheKey = `${seriesTitle.toLowerCase()}#vol${draftVolume}`;
    let existingSeries: { id: string | number; title: string; volume: number; publisherName: string } | null;

    if (seriesCache.has(cacheKey)) {
      existingSeries = seriesCache.get(cacheKey)!;
    } else {
      existingSeries = seriesTitle ? await matcher.findDeSeries(seriesTitle, draftVolume) : null;
      seriesCache.set(cacheKey, existingSeries);
    }

    const issueNum = String(draft.issue.number ?? draft.rawDraft.values.number ?? "");
    const format = draft.issue.format ?? draft.rawDraft.values.format;
    const variantLabel = draft.issue.variant ?? draft.rawDraft.values.variant;

    if (existingSeries) {
      draft.series.id = existingSeries.id;
      draft.series.title = existingSeries.title;
      draft.series.volume = draftVolume;
      draft.series.isNew = false;
      draft.series.publisherName = existingSeries.publisherName;

      const exists = await matcher.issueExists(existingSeries.id, issueNum, format, variantLabel);
      if (exists) {
        if (draft.status === "READY" || draft.status === "NEW_SERIES") {
          draft.status = "COMMITTED";
          draft.selected = false;
          draft.statusMessage = `Ausgabe #${issueNum} wurde bereits importiert`;
        } else {
          draft.status = "DUPLICATE";
          draft.selected = false;
          const formatInfo = format ? ` (${format}${variantLabel ? ` ${variantLabel}` : ""})` : "";
          draft.statusMessage = `Ausgabe #${issueNum}${formatInfo} existiert bereits in ${existingSeries.title}`;
        }
      } else {
        draft.status = "READY";
        draft.statusMessage = undefined;
      }
    } else {
      draft.series.id = null;
      draft.series.title = seriesTitle;
      draft.series.volume = draftVolume;
      draft.series.isNew = true;
      draft.status = "NEW_SERIES";
      draft.statusMessage = "Serie existiert noch nicht in der Datenbank (wird neu angelegt)";
    }

    if (draft.inScope) {
      if (draft.status === "READY") readyCount += 1;
      else if (draft.status === "NEW_SERIES") newSeriesCount += 1;
      else if (draft.status === "DUPLICATE") duplicateCount += 1;
    }
  }

  staged.readyCount = readyCount;
  staged.newSeriesCount = newSeriesCount;
  staged.duplicateCount = duplicateCount;
  staged.updatedAt = new Date().toISOString();
}

export async function toggleStagedPreviewDraftSelection(
  draftId: string,
  selected?: boolean
): Promise<StagedPreviewImport | null> {
  const staged = await readStagedPreviewImport();
  if (!staged) return null;

  const draft = staged.drafts.find((d) => d.id === draftId);
  if (draft) {
    draft.selected = selected !== undefined ? selected : !draft.selected;
    await saveStagedPreviewImport(staged);
  }
  return staged;
}

export async function setStagedPreviewDraftsSelection(
  draftIds: string[],
  selected: boolean
): Promise<StagedPreviewImport | null> {
  const staged = await readStagedPreviewImport();
  if (!staged) return null;

  const idSet = new Set(draftIds);
  for (const draft of staged.drafts) {
    if (idSet.has(draft.id) && draft.status !== "COMMITTED") {
      draft.selected = selected;
    }
  }
  await saveStagedPreviewImport(staged);
  return staged;
}

export async function updateStagedPreviewDraftValues(
  draftId: string,
  values: Partial<PreviewImportDraft["values"]>
): Promise<{ staged: StagedPreviewImport; draft: StagedPreviewDraft } | { error: string; status: number }> {
  const staged = await readStagedPreviewImport();
  if (!staged) {
    return { error: "Kein Import gefunden", status: 404 };
  }
  const draft = staged.drafts.find((d) => d.id === draftId);
  if (!draft) {
    return { error: "Draft nicht gefunden", status: 404 };
  }

  const v = values || {};
  const targetVolume = Number(
    v.series?.volume != null
      ? v.series.volume
      : draft.rawDraft.values?.series?.volume != null
      ? draft.rawDraft.values.series.volume
      : draft.series.volume || 1
  );

  draft.rawDraft.values = {
    ...draft.rawDraft.values,
    ...v,
    series: {
      ...draft.rawDraft.values.series,
      ...v.series,
      volume: targetVolume,
    },
  };

  // Synchronize derived display fields
  const seriesTitle = (v.series?.title || draft.series.title || "").trim();
  const existingSeries = seriesTitle ? await findDeSeriesForBatchImport(seriesTitle, targetVolume) : null;
  const isVariant = Boolean(draft.parentDraftId || v.variant);
  draft.isVariant = isVariant;

  const storiesList = Array.isArray(v.stories) ? v.stories : draft.rawDraft.values.stories || [];
  const parsedPrice = v.price ? parseFloat(String(v.price).replace(",", ".")) : undefined;

  let status: typeof draft.status = draft.status;
  let statusMessage: string | undefined = undefined;

  if (existingSeries) {
    const issueNum = String(v.number ?? draft.issue.number ?? "");
    const format = v.format ?? draft.issue.format;
    const variant = v.variant ?? draft.issue.variant;
    const alreadyExists = await checkDeIssueExists(existingSeries.id, issueNum, format, variant);
    if (alreadyExists) {
      status = "DUPLICATE";
      draft.selected = false;
      const formatInfo = format ? ` (${format}${variant ? ` ${variant}` : ""})` : "";
      statusMessage = `Ausgabe #${issueNum}${formatInfo} existiert bereits in ${existingSeries.title}`;
    } else {
      status = "READY";
      statusMessage = undefined;
      draft.selected = draft.inScope;
    }
  } else {
    status = "NEW_SERIES";
    statusMessage = "Serie existiert noch nicht in der Datenbank (wird neu angelegt)";
    draft.selected = draft.inScope;
  }

  draft.status = status;
  draft.statusMessage = statusMessage;
  draft.series = {
    id: existingSeries?.id ?? null,
    title: existingSeries?.title ?? seriesTitle,
    volume: targetVolume,
    isNew: !existingSeries,
    publisherName: existingSeries?.publisherName || v.series?.publisher?.name || draft.series.publisherName,
  };

  const storiesSummary = storiesList
    .slice(0, 3)
    .map((s) => {
      const parent = (s as { parent?: { issue?: { series?: { title?: string }; number?: string } } })?.parent?.issue;
      if (parent?.series?.title && parent?.number) {
        return `${parent.series.title} #${parent.number}`;
      }
      const record = s as unknown as Record<string, unknown>;
      const title = typeof record.title === "string" ? record.title : "";
      const num = record.number ? `#${record.number}` : "";
      return `${title} ${num}`.trim();
    })
    .filter(Boolean)
    .join(", ");

  draft.issue = {
    number: String(v.number ?? draft.issue.number ?? ""),
    title: String(v.title ?? draft.issue.title ?? ""),
    format: v.format ?? draft.issue.format,
    variant: v.variant ?? draft.issue.variant,
    releasedate: v.releasedate ?? draft.issue.releasedate,
    pages: v.pages != null ? Number(v.pages) : draft.issue.pages,
    price: Number.isFinite(parsedPrice) ? parsedPrice : draft.issue.price,
    currency: v.currency ?? draft.issue.currency ?? "EUR",
    limitation: v.limitation ?? draft.issue.limitation,
    addinfo: v.addinfo ?? draft.issue.addinfo,
    storiesCount: storiesList.length,
    storiesSummary: storiesSummary
      ? `${storiesSummary}${storiesList.length > 3 ? "..." : ""}`
      : undefined,
  };

  // Recalculate summary metrics
  staged.readyCount = staged.drafts.filter((d) => d.inScope && d.status === "READY").length;
  staged.newSeriesCount = staged.drafts.filter((d) => d.inScope && d.status === "NEW_SERIES").length;
  staged.duplicateCount = staged.drafts.filter((d) => d.inScope && d.status === "DUPLICATE").length;

  await saveStagedPreviewImport(staged);
  return { staged, draft };
}

export async function stageUploadedPreviewPdf(
  fileName: string,
  buffer: ArrayBuffer
): Promise<StagedPreviewImport> {
  const [text, layout] = await Promise.all([
    extractTextFromPdfBuffer(buffer.slice(0)),
    extractPdfLayoutFromBuffer(buffer.slice(0)),
  ]);

  const numMatch = fileName.match(/(\d+)/);
  const previewNumber = numMatch ? parseInt(numMatch[1], 10) : 0;

  const queue = await parsePreviewImportQueue({
    fileName,
    text,
    layout,
    seriesReader: {
      findDeSeriesByTitle: readDeSeriesByTitle,
      findUsSeriesByTitle: readUsSeriesByTitle,
    },
  });

  const staged = await buildStagedPreviewImport({
    queue,
    previewNumber,
    matcher: {
      findDeSeries: findDeSeriesForBatchImport,
      issueExists: checkDeIssueExists,
    },
  });

  await saveStagedPreviewImport(staged);
  return staged;
}

