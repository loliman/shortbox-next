import type { TaskList } from "graphile-worker";
import cleanupTask from "./tasks/cleanup";
import rebuildSearchIndexTask from "./tasks/rebuild-search-index";
import updateDeSeriesGenresTask from "./tasks/update-de-series-genres";
import updateStoryBadgesTask from "./tasks/update-story-filters-all";
import checkPaniniPreviewTask from "./tasks/check-panini-preview";
import syncReadingOrdersTask from "./tasks/sync-reading-orders";
import syncUsWikiTask from "./tasks/sync-us-wiki";

export function loadTaskList(): TaskList {
  return {
    "cleanup-db": cleanupTask,
    "update-story-badges": updateStoryBadgesTask,
    "rebuild-search-index": rebuildSearchIndexTask,
    "update-de-series-genres": updateDeSeriesGenresTask,
    "check-panini-preview": checkPaniniPreviewTask,
    "sync-reading-orders": syncReadingOrdersTask,
    "sync-us-wiki": syncUsWikiTask,
  };
}
