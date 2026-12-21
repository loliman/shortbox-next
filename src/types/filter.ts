import type { LayoutRouteData } from "./route-ui";

export interface FieldItem {
  __typename?: string;
  pattern?: boolean;
  name?: string;
  title?: string;
  volume?: string | number;
  us?: boolean;
  publisher?: { name?: string; us?: boolean; [key: string]: unknown };
  type?: string[] | string;
  role?: string[] | string;
  [key: string]: unknown;
}

export type FilterFormatOption = { name: string };
export type FilterDateOption = { date: string; compare: string };
export type FilterNumberOption = { number: string; compare: string; variant: string };
export type FilterArcOption = { title: string; type?: string };
export type FilterAppearanceOption = { name: string; type?: string };
export type FilterRealityOption = { name: string };

export interface FilterValues {
  formats: FilterFormatOption[];
  withVariants: boolean;
  releasedateFrom: string;
  releasedateTo: string;
  releasedateExact: string;
  publishers: FieldItem[];
  series: FieldItem[];
  genres: FieldItem[];
  numberFrom: string;
  numberTo: string;
  numberExact: string;
  numberVariant: string;
  arcs: FilterArcOption[];
  individuals: FieldItem[];
  appearances: FilterAppearanceOption[];
  realities: FilterRealityOption[];
  firstPrint: boolean;
  notFirstPrint: boolean;
  onlyPrint: boolean;
  notOnlyPrint: boolean;
  onlyTb: boolean;
  notOnlyTb: boolean;
  exclusive: boolean;
  notExclusive: boolean;
  reprint: boolean;
  notReprint: boolean;
  otherOnlyTb: boolean;
  notOtherOnlyTb: boolean;
  onlyOnePrint: boolean;
  notOnlyOnePrint: boolean;
  noPrint: boolean;
  notNoPrint: boolean;
  onlyCollected: boolean;
  onlyNotCollected: boolean;
  onlyNotCollectedNoOwnedVariants: boolean;
  noComicguideId: boolean;
  noContent: boolean;
  onlyDoubleTrippleCollected: boolean;
  onlyDoubleTripplePublisherCollected: boolean;
  onlyNotOwnedUsMaterial: boolean;
  onlyIssuesWithMultipleCollectedVariants: boolean;
  onlyNeededIssues: boolean;
  onlyNeededByRules: boolean;
  onlyNotNeededByRules: boolean;
  onlyIncompleteSeries: boolean;
  onlyUnownedFirstPrints: boolean;
  onlyUnownedPublisherFirstPrints: boolean;
  onlyNewUsMaterial: boolean;
  excludeOnlyNewUsMaterial: boolean;
  onlySellingList: boolean;
  onlyFirstOfMonthRelease: boolean;
  onlyNeededDeComics2024: boolean;
  crossPublishers: FieldItem[];
  crossSeries: FieldItem[];
  crossNumber: string;
  crossVolume: string;
  crossStartYear: string;
  crossEndYear: string;
  contentFilterMode: "and" | "or";
  crossExclusive: boolean;
}

export interface FilterSubmitValues {
  formats?: string[];
  withVariants?: boolean;
  releasedates?: FilterDateOption[];
  publishers?: FieldItem[];
  series?: FieldItem[];
  genres?: string[];
  numbers?: FilterNumberOption[];
  arcs?: FilterArcOption[];
  individuals?: FieldItem[];
  appearances?: FilterAppearanceOption[];
  realities?: FilterRealityOption[];
  firstPrint?: boolean;
  notFirstPrint?: boolean;
  onlyPrint?: boolean;
  notOnlyPrint?: boolean;
  onlyTb?: boolean;
  notOnlyTb?: boolean;
  exclusive?: boolean;
  notExclusive?: boolean;
  reprint?: boolean;
  notReprint?: boolean;
  otherOnlyTb?: boolean;
  notOtherOnlyTb?: boolean;
  onlyOnePrint?: boolean;
  notOnlyOnePrint?: boolean;
  noPrint?: boolean;
  notNoPrint?: boolean;
  onlyCollected?: boolean;
  onlyNotCollected?: boolean;
  onlyNotCollectedNoOwnedVariants?: boolean;
  noComicguideId?: boolean;
  noContent?: boolean;
  us?: boolean;
  onlyDoubleTrippleCollected?: boolean;
  onlyDoubleTripplePublisherCollected?: boolean;
  onlyNotOwnedUsMaterial?: boolean;
  onlyIssuesWithMultipleCollectedVariants?: boolean;
  onlyNeededIssues?: boolean;
  onlyNeededByRules?: boolean;
  onlyNotNeededByRules?: boolean;
  onlyIncompleteSeries?: boolean;
  onlyUnownedFirstPrints?: boolean;
  onlyUnownedPublisherFirstPrints?: boolean;
  onlyNewUsMaterial?: boolean;
  excludeOnlyNewUsMaterial?: boolean;
  onlySellingList?: boolean;
  onlyFirstOfMonthRelease?: boolean;
  onlyNeededDeComics2024?: boolean;
  crossPublishers?: FieldItem[];
  crossSeries?: FieldItem[];
  crossNumber?: string;
  crossVolume?: number;
  crossStartYear?: number;
  crossEndYear?: number | null;
  contentFilterMode?: "and" | "or";
  crossExclusive?: boolean;
}

export interface FilterPageProps {
  us: boolean;
  query?: { filter?: string; from?: string; tab?: string } | null;
  selected: LayoutRouteData["selected"];
  hasSession?: boolean;
}

export interface FilterFormikBag {
  values: FilterValues;
  setFieldValue: (field: string, value: unknown) => void;
}
