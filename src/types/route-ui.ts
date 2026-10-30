import type { SelectedRoot } from "./domain";

export type HierarchyLevelType = "ROOT" | "PUBLISHER" | "SERIES" | "ISSUE";

export type RouteQuery = Record<string, unknown>;

export interface LayoutRouteData {
  selected: SelectedRoot;
  level: HierarchyLevelType;
  us: boolean;
  query?: RouteQuery | null;
  initialFilterCount?: number | null;
}
