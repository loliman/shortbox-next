import { HierarchyLevel } from "../../../../lib/routes/hierarchy";
import { stripItem } from "../../../../util/util";
import { createEmptyIssueValues } from "./constants";
import type { IssueEditorFormValues, IssueEditorNeighborRef } from "./types";
import { ensureFieldItemClientId } from "../issue-sections/defaults";

function asArray<T>(value: T[] | undefined | null): T[] {
  return Array.isArray(value) ? value : [];
}

function deepClone<T>(value: T): T {
  return structuredClone(value);
}

export function normalizeIssueEditorValues(
  value: IssueEditorFormValues | undefined
): IssueEditorFormValues {
  const defaults = createEmptyIssueValues();
  const source = value || defaults;

  return {
    title: readTextValue(source.title),
    series: {
      ...defaults.series,
      ...source.series,
      title: readTextValue(source.series?.title),
      volume: source.series?.volume ?? defaults.series.volume,
      publisher: {
        ...defaults.series.publisher,
        ...source.series?.publisher,
        name: readTextValue(source.series?.publisher?.name),
        us: Boolean(source.series?.publisher?.us),
      },
    },
    number: readTextValue(source.number),
    variant: readTextValue(source.variant),
    cover: source.cover ?? defaults.cover,
    format: readTextValue(source.format) || defaults.format,
    limitation: readTextValue(source.limitation),
    pages: source.pages ?? defaults.pages,
    releasedate: readTextValue(source.releasedate),
    price: source.price == null ? "" : String(source.price),
    currency: readTextValue(source.currency),
    individuals: Array.isArray(source.individuals) ? source.individuals : [],
    addinfo: readTextValue(source.addinfo),
    comicguideid: source.comicguideid,
    gcdid: source.gcdid,
    isbn: readTextValue(source.isbn),
    productcode: readTextValue(source.productcode),
    prevIssue: source.prevIssue ?? null,
    nextIssue: source.nextIssue ?? null,
    arcs: Array.isArray(source.arcs) ? source.arcs : [],
    stories: Array.isArray(source.stories)
      ? source.stories.map((story) => ensureFieldItemClientId(story))
      : [],
    bundleItems: Array.isArray(source.bundleItems)
      ? source.bundleItems.map((item) => ensureFieldItemClientId(item))
      : [],
    copyBatch: {
      enabled: Boolean(source.copyBatch?.enabled),
      count: source.copyBatch?.count ?? defaults.copyBatch.count,
      prefix: readTextValue(source.copyBatch?.prefix),
    },
  };
}

function normalizeNeighborRef(value: unknown): IssueEditorNeighborRef | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const series = raw.series as Record<string, unknown> | undefined;
  const title = readTextValue(series?.title);
  const number = readTextValue(raw.number);
  if (!title && !number) return null;
  return {
    id: raw.id ? String(raw.id) : null,
    series: {
      title,
      volume: (series?.volume as number | string) ?? 1,
      startyear: (series?.startyear as number | string) ?? 0,
    },
    number,
  };
}

function normalizeSeries(series: Record<string, unknown> | undefined, fallbackUs = false) {
  if (!series) return createEmptyIssueValues().series;

  const publisher = (series.publisher || {}) as { name?: string; us?: boolean };
  return {
    title: readTextValue(series.title),
    volume: (series.volume as number | string) || 0,
    publisher: {
      name: readTextValue(publisher.name),
      us: typeof publisher.us === "boolean" ? publisher.us : fallbackUs,
    },
  };
}

function normalizeStory(story: Record<string, unknown>, usIssue: boolean) {
  const parent = (story.parent || {}) as {
    number?: number;
    title?: string;
    issue?: {
      number?: string;
      legacy_number?: string;
      series?: { title?: string; volume?: number; startyear?: number };
    };
  };
  const parentIssue = parent.issue ?? {};
  const parentSeries = parentIssue.series ?? {};
  const exclusive = Boolean(story.exclusive || usIssue);

  return ensureFieldItemClientId({
    id: story.id,
    _id: story._id,
    uuid: story.uuid,
    title: readTextValue(story.title),
    number: story.number,
    addinfo: readTextValue(story.addinfo),
    part: readTextValue(story.part),
    exclusive,
    individuals:
      !exclusive && !story.individuals
        ? undefined
        : asArray(story.individuals as Array<Record<string, unknown>>).map((entry) =>
            stripItem(entry)
          ),
    appearances:
      !exclusive && !story.appearances
        ? undefined
        : asArray(story.appearances as Array<Record<string, unknown>>).map((entry) =>
            stripItem(entry)
          ),
    parent: exclusive
      ? undefined
      : {
          number: parent.number || 0,
          title: readTextValue(parent.title),
          issue: {
            series: {
              title: readTextValue(parentSeries.title),
              volume: parentSeries.volume || 0,
              startyear: parentSeries.startyear || undefined,
            },
            number: readTextValue(parentIssue.number),
            legacy_number: readTextValue(parentIssue.legacy_number),
          },
        },
    children: story.children,
  });
}

export function buildIssueCreateDefaultValues(
  selected?: Record<string, unknown>,
  level?: string
): IssueEditorFormValues {
  const defaults = createEmptyIssueValues();

  if (!selected) return defaults;
  const selectedUs = Boolean((selected as { us?: boolean }).us);
  defaults.series.publisher.us = selectedUs;

  if (level === HierarchyLevel.PUBLISHER) {
    const selectedPublisher = (selected.publisher || {}) as { name?: string; us?: boolean };
    defaults.series.publisher = {
      name: readTextValue(selectedPublisher.name),
      us: typeof selectedPublisher.us === "boolean" ? selectedPublisher.us : selectedUs,
    };
  } else if (level === HierarchyLevel.SERIES) {
    defaults.series = normalizeSeries(
      selected.series as Record<string, unknown> | undefined,
      selectedUs
    );
  } else if (level === HierarchyLevel.ISSUE) {
    const selectedIssue = selected.issue as { series?: Record<string, unknown> } | undefined;
    defaults.series = normalizeSeries(selectedIssue?.series, selectedUs);
  }

  return defaults;
}

export function mapIssueToEditorDefaultValues(
  issueData: Record<string, unknown>,
  copyMode: boolean
): IssueEditorFormValues {
  const values = deepClone(issueData || {});
  const merged = buildMergedIssueEditorValues(values);

  if (!copyMode) {
    return normalizeEditDefaults(merged, values);
  }

  return {
    ...merged,
    variant: "",
    isbn: "",
    productcode: "",
    prevIssue: null,
    nextIssue: null,
    stories: [],
    bundleItems: [],
    individuals: [],
    arcs: [],
    cover: undefined,
    copyBatch: {
      enabled: false,
      count: 1,
      prefix: "",
    },
  };
}

type RawBundleItemInput = {
  id?: string | number | null;
  fkBundleVariant?: string | number | null;
  versionLabel?: unknown;
  position?: number;
  rawTitle?: unknown;
  addInfo?: unknown;
  addinfo?: unknown;
  containedIssue?: {
    number?: unknown;
    series?: {
      title?: unknown;
      volume?: number | string;
      publisher?: {
        name?: unknown;
        us?: unknown;
      } | null;
    } | null;
  } | null;
};

function normalizeBundleItem(item: RawBundleItemInput) {
  const containedIssue = item.containedIssue ? {
    series: {
      title: readTextValue(item.containedIssue.series?.title),
      volume: item.containedIssue.series?.volume ?? 1,
      publisher: {
        name: readTextValue(item.containedIssue.series?.publisher?.name),
        us: Boolean(item.containedIssue.series?.publisher?.us),
      },
    },
    number: readTextValue(item.containedIssue.number),
  } : null;

  return ensureFieldItemClientId({
    id: item.id,
    versionLabel: readTextValue(item.versionLabel),
    position: item.position ?? 1,
    rawTitle: readTextValue(item.rawTitle),
    addInfo: readTextValue(item.addInfo ?? item.addinfo),
    containedIssue,
  });
}

function buildMergedIssueEditorValues(values: Record<string, unknown>): IssueEditorFormValues {
  const defaults = createEmptyIssueValues();
  const series = normalizeSeries(values.series as Record<string, unknown> | undefined);
  const usIssue = Boolean(series.publisher.us);

  return {
    ...defaults,
    variantId: values.variantId ? String(values.variantId) : undefined,
    title: readTextValue(values.title),
    series,
    cover: values.cover || "",
    number: readTextValue(values.number),
    variant: readTextValue(values.variant),
    format: readTextValue(values.format) || defaults.format,
    limitation: readTextValue(values.limitation),
    pages: Number(values.pages || 0),
    releasedate: formatDateString(values.releasedate) || defaults.releasedate,
    price: readTextValue(values.price) || defaults.price,
    currency: readTextValue(values.currency) || defaults.currency,
    addinfo: readTextValue(values.addinfo),
    comicguideid: Number(values.comicguideid || 0),
    gcdid: Number(values.gcdid || 0),
    isbn: readTextValue(values.isbn),
    productcode: readTextValue(values.productcode),
    prevIssue: normalizeNeighborRef(values.prevIssue),
    nextIssue: normalizeNeighborRef(values.nextIssue),
    individuals: asArray(values.individuals as Array<Record<string, unknown>>).map((individual) => ({
      name: individual.name,
      type: individual.type,
    })),
    arcs: asArray(values.arcs as Array<Record<string, unknown>>).map((arc) => ({
      title: arc.title,
      type: arc.type,
    })),
    stories: asArray(values.stories as Array<Record<string, unknown>>).map((story) =>
      normalizeStory(story, usIssue)
    ),
    bundleItems: asArray(values.bundleItems as Array<Record<string, unknown>>)
      .filter((item: RawBundleItemInput) => {
        const activeVariantId = values.variantId ? String(values.variantId) : null;
        const activeVariantLabel = readTextValue(values.variant);
        if (item.fkBundleVariant && activeVariantId) {
          return String(item.fkBundleVariant) === activeVariantId;
        }
        return readTextValue(item.versionLabel) === activeVariantLabel;
      })
      .map((item) => normalizeBundleItem(item)),
  };
}

function normalizeEditDefaults(
  merged: IssueEditorFormValues,
  values: Record<string, unknown>
): IssueEditorFormValues {
  const normalized: IssueEditorFormValues = { ...merged };
  if (values.variantId == null) normalized.variantId = undefined;
  if (values.releasedate == null) normalized.releasedate = "";
  if (values.price == null) normalized.price = "";
  if (values.currency == null) normalized.currency = "";
  if (values.pages == null) normalized.pages = undefined;
  if (values.comicguideid == null) normalized.comicguideid = undefined;
  if (values.gcdid == null) normalized.gcdid = undefined;
  if (values.limitation == null) normalized.limitation = "";
  if (values.isbn == null) normalized.isbn = "";
  if (values.productcode == null) normalized.productcode = "";
  if (values.addinfo == null) normalized.addinfo = "";
  if (values.title == null) normalized.title = "";
  if (values.format == null) normalized.format = "";
  if (values.variant == null) normalized.variant = "";
  return normalized;
}

function formatDateString(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = typeof value === "string" ? value.trim() : "";
  if (!str) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  if (str.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  const date = new Date(str);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function readTextValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}
