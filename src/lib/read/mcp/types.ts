export type McpPublisher = {
  id: number;
  name: string;
  original: boolean;
  startYear: number;
  endYear: number | null;
  totalIssues: number;
  collectedIssues: number;
};

export type McpSeriesRow = {
  id: number;
  title: string;
  volume: number;
  publisher: string;
  startYear: number;
  endYear: number | null;
  total: number;
  collected: number;
  missing: number;
  completionPercent: number;
  isComplete: boolean;
};

export type McpIssueRow = {
  id: number;
  series: string;
  seriesId: number;
  volume: number;
  publisher: string;
  number: string;
  title: string | null;
  format: string;
  variant: string | null;
  releaseDate: string | null;
  collected: boolean;
  price: string | null;
  flags: {
    isReprintOnly: boolean;
    hasFirstPrint: boolean;
    hasOnlyPrint: boolean;
    hasExclusiveStory: boolean;
    hasOtherOnlyTb: boolean;
  };
  usOriginals?: {
    title: string;
    volume: number;
    number: string;
    releaseDate: string | null;
  }[];
};

export type McpSeriesDetails = McpSeriesRow & {
  issues: McpIssueRow[];
};

export type McpIssueDetails = McpIssueRow & {
  pages: number | null;
  isbn: string | null;
  stories: {
    id: number;
    title: string;
    part: string;
    isFirstApp: boolean;
    isOnlyApp: boolean;
    isReprint: boolean;
  }[];
};

export type McpSearchResult = {
  id: number;
  type: "issue" | "series" | "publisher";
  label: string;
  publisher: string | null;
  seriesTitle: string | null;
  volume: number | null;
  startYear: number | null;
  issueNumber: string | null;
  format: string | null;
  variant: string | null;
  us: boolean;
  url: string;
};

export type McpIssueCollectionStatus = {
  type: "issue";
  id: number;
  number: string;
  title: string | null;
  series: string;
  seriesId: number;
  volume: number;
  publisher: string;
  isUs: boolean;
  collected: boolean;
  collectedVariants: Array<{
    id: number;
    format: string;
    variantLabel: string | null;
    price: string | null;
    releaseDate: string | null;
  }>;
  allVariantsCount: number;
  flags: {
    isReprintOnly: boolean;
    hasFirstPrint: boolean;
    hasOnlyPrint: boolean;
  };
};

export type McpSeriesCollectionStatus = {
  type: "series";
  id: number;
  title: string;
  volume: number;
  startYear: number;
  endYear: number | null;
  publisher: string;
  isUs: boolean;
  totalIssues: number;
  collectedCount: number;
  missingCount: number;
  completionPercent: number;
  isComplete: boolean;
  missingNumbers: string[];
  collectedNumbers: string[];
};

export type McpStoryPublicationMatch = {
  issueId: number;
  series: string;
  seriesId: number;
  volume: number;
  publisher: string;
  number: string;
  title: string | null;
  isUs: boolean;
  collected: boolean;
  matchingStories: string[];
  formats: string[];
};

export type McpStoryPublicationResult = {
  sourceIssue: {
    id: number;
    number: string;
    title: string | null;
    series: string;
    volume: number;
    publisher: string;
    isUs: boolean;
    storiesCount: number;
  };
  publications: McpStoryPublicationMatch[];
};

export type McpHealthFinding = {
  rule: string;
  severity: "ERROR" | "WARNING" | "INFO";
  message: string;
  storyId?: number;
  storyNumber?: number;
  storyTitle?: string;
};

export type McpIssueHealthReport = {
  issueId: number;
  series: string;
  seriesId: number;
  number: string;
  title: string | null;
  publisher: string;
  isUs: boolean;
  healthScore: number;
  storiesCount: number;
  variantsCount: number;
  findings: McpHealthFinding[];
};

export type McpAuditPublicationHealthResult = {
  summary: {
    totalAudited: number;
    issuesWithErrors: number;
    issuesWithWarnings: number;
    cleanIssues: number;
    averageHealthScore: number;
  };
  issues: McpIssueHealthReport[];
};

export type McpDeepSearchResult = {
  query: string;
  totalMatches: number;
  characters: Array<{ id: number; name: string; type: string; storyCount: number }>;
  arcs: Array<{ id: number; title: string; issueCount: number }>;
  creators: Array<{ id: number; name: string; types: string[]; issueCount: number }>;
  stories: Array<{ id: number; title: string; issueId: number; seriesTitle: string; issueNumber: string; isUs: boolean }>;
  publications: McpSearchResult[];
};

export type McpStorylineChronologyResult = {
  arc: { id: number; title: string; type: string };
  totalIssues: number;
  collectedIssues: number;
  completionPercent: number;
  issues: Array<{
    usIssue: {
      id: number;
      series: string;
      number: string;
      title: string | null;
      releaseDate: string | null;
    };
    isCollected: boolean;
    germanEditions: Array<{
      id: number;
      series: string;
      number: string;
      publisher: string;
      format: string;
      collected: boolean;
      storyTitle: string;
    }>;
  }>;
};

export type McpUsRunCoverageRaw = {
  usSeries: { id: number; title: string; publisher: string };
  runRange: { start: string; end: string; totalRequested: number };
  collectedNumbers: string[];
  availableUncollectedNumbers: string[];
  neverTranslatedNumbers: string[];
  details: Array<{
    usNumber: string;
    status: "COLLECTED" | "AVAILABLE_UNCOLLECTED" | "NEVER_TRANSLATED";
    germanPublications: Array<{
      issueId: number;
      series: string;
      number: string;
      publisher: string;
      format: string;
      collected: boolean;
    }>;
  }>;
};

export type McpUpgradeCandidate = {
  issueId: number;
  series: string;
  seriesId: number;
  number: string;
  publisher: string;
  ownedVariant: {
    id: number;
    format: string;
    variantLabel: string | null;
    price: string | null;
  };
  upgradeVariant: {
    id: number;
    format: string;
    variantLabel: string | null;
    price: string | null;
    limitation: number | null;
    isbn: string | null;
  };
};
