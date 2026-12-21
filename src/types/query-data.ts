export interface DateFilter {
  date?: string | null;
  compare?: string | null;
}

export interface NumberFilter {
  number?: string | number | null;
  compare?: string | null;
}

export interface Filter {
  us?: boolean;
  withVariants?: boolean;
  publishers?: Array<{ name?: string | null } | null>;
  series?: Array<{ title?: string | null; volume?: number | null } | null>;
  numbers?: Array<NumberFilter | null>;
  releasedates?: Array<DateFilter | null>;
  formats?: Array<string | null>;
  genres?: Array<string | null>;
  arcs?: Array<{ title?: string | null } | null>;
  appearances?: Array<{ name?: string | null } | null>;
  noComicguideId?: boolean;
  noContent?: boolean;
  onlyDoubleTrippleCollected?: boolean;
  onlyDoubleTripplePublisherCollected?: boolean;
  onlyNotOwnedUsMaterial?: boolean;
  onlyNeededByRules?: boolean;
  onlyNotNeededByRules?: boolean;
  onlyUnownedFirstPrints?: boolean;
  onlyUnownedPublisherFirstPrints?: boolean;
  crossPublishers?: Array<{ name?: string | null } | null>;
  crossSeries?: Array<{ title?: string | null; volume?: number | null; startyear?: number | null; endyear?: number | null } | null>;
  crossNumber?: string;
  crossVolume?: number;
  crossStartYear?: number;
  crossEndYear?: number | null;
  [key: string]: unknown;
}

export interface Individual {
  name?: string | null;
  type?: Array<string | null> | string | null;
  role?: Array<string | null> | string | null;
  __typename?: "Individual";
  [key: string]: unknown;
}

export interface Edge<T> {
  cursor?: string | null;
  node?: T | null;
}

export interface PageInfo {
  endCursor?: string | null;
  hasNextPage?: boolean | null;
}

export interface Connection<T> {
  edges: Array<Edge<T> | null>;
  pageInfo: PageInfo;
}

export type { Issue, Publisher, Series } from "./domain";
