export interface WikiFieldDiff {
  path: string;
  label: string;
  category: "series" | "issue" | "variant" | "story" | "cover";
  before: string;
  after: string;
}

export interface LocalUsSeriesSnapshot {
  id: string;
  title: string;
  volume: number;
  startYear: number;
  endYear: number;
  genre: string;
  publisherName: string;
  wikiTitle: string | null;
}

export interface LocalUsVariantSnapshot {
  id: string;
  format: string;
  variantLabel: string;
  releaseDate: string;
  price: number | null;
  currency: string;
  coverUrl: string;
  coverIndividuals: Array<{ name: string; type: string }>;
}

export interface LocalUsStorySnapshot {
  id: string;
  number: number;
  title: string;
  individuals: Array<{ name: string; type: string }>;
  appearances: Array<{ name: string; type: string; role: string }>;
}

export interface LocalUsIssueSnapshot {
  id: string;
  number: string;
  legacyNumber: string;
  wikiTitle: string | null;
  primaryVariant: LocalUsVariantSnapshot | null;
  variants: LocalUsVariantSnapshot[];
  individuals: Array<{ name: string; type: string }>;
  arcs: Array<{ title: string; type: string }>;
  stories: LocalUsStorySnapshot[];
}
