export interface CrawledSeries {
  title: string;
  volume: number;
  startyear: number;
  endyear: number;
  publisherName: string;
  genre?: string;
  wikiPageId?: number;
  wikiTitle?: string;
  wikiRevId?: number;
}

export interface CrawledStory {
  number: number;
  title: string;
  addinfo?: string;
  part?: string;
  reprintOf?: CrawledStoryReference;
  individuals?: CrawledIndividual[];
  appearances?: CrawledAppearance[];
}

export interface CrawledStoryReference {
  number?: number;
  issue: {
    number: string;
    series: {
      title: string;
      volume: number;
    };
  };
}

export interface CrawledIssue {
  number: string;
  legacyNumber?: string;
  releasedate: string;
  price: number;
  currency: string;
  variant?: string;
  format?: string;
  series?: {
    title: string;
    volume: number;
    startyear?: number;
    endyear?: number;
    genre?: string;
    publisher?: {
      name: string;
    };
  };
  stories: CrawledStory[];
  cover?: CrawledCover;
  variants?: unknown[];
  individuals?: CrawledIndividual[];
  arcs?: CrawledArc[];
  collectedIssues?: CrawledIssueReference[];
  containedIssues?: CrawledIssueReference[];
  wikiPageId?: number;
  wikiTitle?: string;
  wikiRevId?: number;
}

export interface CrawledIssueReference {
  number: string;
  storyTitle?: string;
  series: {
    title: string;
    volume: number;
  };
}

export interface CrawledAppearance {
  name: string;
  type: string;
  role?: string;
  firstapp?: boolean;
}

export interface CrawledArc {
  title: string;
  type: string;
}

export interface CrawledIndividual {
  name: string;
  type: string;
}

export interface CrawledCover {
  number: number;
  url?: string;
  individuals: CrawledIndividual[];
}

export type PageTitleResolution = {
  requestedPageTitle: string;
  resolvedPageTitle: string;
  wikiPageId?: number;
  wikiRevId?: number;
};

export type WikiPageInfo = {
  requestedTitle?: string;
  pageId?: number;
  title?: string;
  revId?: number;
  missing: boolean;
  redirected: boolean;
};

export type CrawlIssueOptions = {
  pageTitleResolution?: PageTitleResolution;
};
