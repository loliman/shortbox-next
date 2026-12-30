export interface IssueEditorNeighborRef {
  id?: string | null;
  series: {
    title: string;
    volume: number | string;
    startyear?: number | string;
  };
  number: string;
}

export interface IssueEditorFormValues {
  variantId?: string | number | null;
  title: string;
  series: {
    title: string;
    volume: number | string;
    publisher: {
      name: string;
      us: boolean;
    };
  };
  number: string;
  variant: string;
  cover: { __typename?: string; url?: string } | string | null | undefined;
  format?: string;
  limitation?: string;
  pages?: number;
  releasedate: string;
  price?: string;
  currency?: string;
  individuals: Array<Record<string, unknown>>;
  addinfo: string;
  comicguideid?: number;
  gcdid?: number;
  isbn?: string;
  productcode?: string;
  prevIssue?: IssueEditorNeighborRef | null;
  nextIssue?: IssueEditorNeighborRef | null;
  arcs?: Array<Record<string, unknown>>;
  stories: Array<Record<string, unknown>>;
  bundleItems: Array<Record<string, unknown>>;
  storyString?: string;
  copyBatch: {
    enabled: boolean;
    count: number | string;
    prefix: string;
  };
}
