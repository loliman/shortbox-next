import type {
  AdminTaskDefinition,
  AdminTaskName,
  AdminTaskPayloads,
  CheckPaniniPreviewTaskPayload,
  CleanupTaskPayload,
  RebuildSearchIndexTaskPayload,
  SyncReadingOrdersTaskPayload,
  SyncUsWikiTaskPayload,
  UpdateDeSeriesGenresTaskPayload,
  UpdateStoryFiltersTaskPayload,
} from "../types/admin-tasks";

export type {
  AdminTaskDefinition,
  AdminTaskName,
  AdminTaskPayloads,
  CheckPaniniPreviewTaskPayload,
  CleanupTaskPayload,
  RebuildSearchIndexTaskPayload,
  SyncReadingOrdersTaskPayload,
  SyncUsWikiTaskPayload,
  UpdateDeSeriesGenresTaskPayload,
  UpdateStoryFiltersTaskPayload,
};

export const ADMIN_TASK_DEFINITIONS: AdminTaskDefinition[] = [
  {
    name: "cleanup-db",
    label: "Cleanup",
    description: "Entfernt inkonsistente Daten in der Datenbank.",
  },
  {
    name: "update-story-badges",
    label: "Update Story Badges",
    description: "Berechnet Story Badges für alle Issues neu.",
  },
  {
    name: "rebuild-search-index",
    label: "Rebuild Search Index",
    description: "Baut den QuickSearch-Index aus Publishern, Serien und Ausgaben neu auf.",
  },
  {
    name: "update-de-series-genres",
    label: "Update DE Series Genres",
    description: "Leitet Genres fuer DE-Serien aus verknuepften US-Stories und deren US-Serien ab.",
  },
  {
    name: "check-panini-preview",
    label: "Check Panini Preview",
    description: "Prüft auf neue Panini Vorschauen, lädt diese im Hintergrund und bereitet den Marvel-Import vor.",
  },
  {
    name: "sync-reading-orders",
    label: "Sync Reading Orders",
    description: "Erzeugt Reading Orders aus den bestehenden Marvel-Wiki-Arcs und -Events in der Datenbank.",
  },
  {
    name: "sync-us-wiki",
    label: "US Wiki Watchdog",
    description:
      "Prueft US-Serien und -Ausgaben per MediaWiki pageid auf Umbenennungen, Verschiebungen, Revisionen und Duplikate.",
  },
];

export const ADMIN_TASK_DEFINITION_BY_NAME: Record<AdminTaskName, AdminTaskDefinition> = {
  "cleanup-db": ADMIN_TASK_DEFINITIONS[0],
  "update-story-badges": ADMIN_TASK_DEFINITIONS[1],
  "rebuild-search-index": ADMIN_TASK_DEFINITIONS[2],
  "update-de-series-genres": ADMIN_TASK_DEFINITIONS[3],
  "check-panini-preview": ADMIN_TASK_DEFINITIONS[4],
  "sync-reading-orders": ADMIN_TASK_DEFINITIONS[5],
  "sync-us-wiki": ADMIN_TASK_DEFINITIONS[6],
};

export const isAdminTaskName = (value: string): value is AdminTaskName =>
  ADMIN_TASK_DEFINITIONS.some((task) => task.name === value);

export const MAX_TASK_DETAILS_CHARS = 1_000_000;

export const toStoredDetails = (details: string): string => {
  if (details.length <= MAX_TASK_DETAILS_CHARS) return details;
  return (
    details.slice(0, MAX_TASK_DETAILS_CHARS) +
    "\n\n[truncated] details exceeded storage limit and were truncated."
  );
};
