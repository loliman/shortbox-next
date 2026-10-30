import "server-only";

export type {
  McpAuditPublicationHealthResult,
  McpDeepSearchResult,
  McpHealthFinding,
  McpIssueCollectionStatus,
  McpIssueDetails,
  McpIssueHealthReport,
  McpIssueRow,
  McpPublisher,
  McpSearchResult,
  McpSeriesCollectionStatus,
  McpSeriesDetails,
  McpSeriesRow,
  McpStorylineChronologyResult,
  McpStoryPublicationMatch,
  McpStoryPublicationResult,
  McpUpgradeCandidate,
  McpUsRunCoverageRaw,
} from "./mcp/types";

export {
  mcpGetIssueDetails,
  mcpGetSeriesDetails,
  mcpGetStorylineChronology,
  mcpListIssues,
  mcpListPublishers,
  mcpListSeries,
  mcpResolveStoryPublications,
  mcpSearchCatalog,
  mcpSearchDeepCatalog,
} from "./mcp/catalog-read";

export {
  mcpAnalyzeUsRunCoverage,
  mcpCheckCollectionStatus,
  mcpFindDuplicateVariants,
  mcpFindSellableReprints,
  mcpFindUpgradeCandidates,
  mcpGetCollectionStats,
} from "./mcp/collection-read";

export {
  mcpAuditPublicationHealth,
  mcpGetIssueCurationData,
} from "./mcp/health-audit-read";
