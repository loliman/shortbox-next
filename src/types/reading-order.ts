export interface ReadingOrderTargetIssue {
  id: string;
  label: string;
  url: string;
  format?: string | null;
  collected: boolean;
  partNumber?: number | null;
}

export interface RawReadingOrderEntryInput {
  fkIssue: string;
  position: number;
  note?: string;
  usLabel: string;
  usUrl: string;
  deTargets: ReadingOrderTargetIssue[];
}

export interface RawReadingOrderInput {
  readingOrderId: string;
  title: string;
  slug: string;
  arcType?: string | null;
  entries: RawReadingOrderEntryInput[];
}

export interface ReadingOrderStepLink {
  usIssueId: string;
  usLabel: string;
  usUrl: string;
  position: number;
  note?: string;
  deTargets: ReadingOrderTargetIssue[];
}

export interface SeriesNeighborLink {
  id: string;
  label: string;
  url: string;
}

export interface SeriesNavigationContext {
  previous: SeriesNeighborLink | null;
  next: SeriesNeighborLink | null;
}

export interface ProductCodeNavigationContext {
  codeFamily: string;
  currentCode: string;
  currentNumber: number;
  previous: SeriesNeighborLink | null;
  next: SeriesNeighborLink | null;
}

export interface ReadingOrderNavigationStep {
  currentUsLabel: string;
  currentPosition: number;
  previous: ReadingOrderStepLink | null;
  next: ReadingOrderStepLink | null;
}

export interface IssueReadingOrderContext {
  readingOrderId: string;
  title: string;
  slug: string;
  arcType?: string | null;
  currentUsLabel?: string;
  currentPosition: number;
  currentEndPosition?: number;
  totalEntries: number;
  isMock?: boolean;
  steps: ReadingOrderNavigationStep[];
  previous: ReadingOrderStepLink | null;
  next: ReadingOrderStepLink | null;
}
