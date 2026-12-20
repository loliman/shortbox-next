import type React from "react";
import type { Issue } from "../../../types/domain";
import type { SessionData } from "../../../types/session";
import type { RouteQuery } from "../../../types/route-ui";
import type { ItemLike, QueryParams } from "./contains/expanded";

export type IssueDetailsSlotProps = {
  issue?: Issue;
  query?: RouteQuery | null;
  us?: boolean;
  session?: SessionData | null;
  selected?: unknown;
  [key: string]: unknown;
};

export type IssueDetailsSlotComponent = (
  props: IssueDetailsSlotProps
) => React.ReactNode | Promise<React.ReactNode>;

export type ContainsTitleSlotProps<TItem = ItemLike> = {
  item: TItem;
  query?: QueryParams;
  us?: boolean;
  simple?: boolean;
  allowInteractiveActions?: boolean;
  [key: string]: unknown;
};

export type ContainsTitleSlotComponent<TItem = ItemLike> = (
  props: ContainsTitleSlotProps<TItem>
) => React.ReactNode | Promise<React.ReactNode>;

export type ContainsNavigationSlotProps<TItem = ItemLike> = {
  item: TItem;
  query?: QueryParams;
  us?: boolean;
  [key: string]: unknown;
};

export type ContainsNavigationSlotComponent<TItem = ItemLike> = (
  props: ContainsNavigationSlotProps<TItem>
) => React.ReactNode | Promise<React.ReactNode>;

export type ContainsDetailsSlotProps<TItem = ItemLike> = {
  item: TItem;
  query?: QueryParams;
  us?: boolean;
  [key: string]: unknown;
};

export type ContainsDetailsSlotComponent<TItem = ItemLike> = (
  props: ContainsDetailsSlotProps<TItem>
) => React.ReactNode | Promise<React.ReactNode>;
