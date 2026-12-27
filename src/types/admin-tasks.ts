export type CleanupTaskPayload = {
  dryRun?: boolean;
};

export type UpdateStoryFiltersTaskPayload = {
  dryRun?: boolean;
  batchSize?: number;
};

export type RebuildSearchIndexTaskPayload = {
  dryRun?: boolean;
};

export type UpdateDeSeriesGenresTaskPayload = {
  dryRun?: boolean;
};

export type CheckPaniniPreviewTaskPayload = {
  dryRun?: boolean;
};

export type SyncReadingOrdersTaskPayload = {
  dryRun?: boolean;
  eventSlug?: string;
};

export type SyncUsWikiTaskPayload = {
  dryRun?: boolean;
  batchSize?: number;
};

export type AdminTaskPayloads = {
  "cleanup-db": CleanupTaskPayload;
  "update-story-badges": UpdateStoryFiltersTaskPayload;
  "rebuild-search-index": RebuildSearchIndexTaskPayload;
  "update-de-series-genres": UpdateDeSeriesGenresTaskPayload;
  "check-panini-preview": CheckPaniniPreviewTaskPayload;
  "sync-reading-orders": SyncReadingOrdersTaskPayload;
  "sync-us-wiki": SyncUsWikiTaskPayload;
};

export type AdminTaskName = keyof AdminTaskPayloads;

export type AdminTaskDefinition<TName extends AdminTaskName = AdminTaskName> = {
  name: TName;
  label: string;
  description: string;
};
