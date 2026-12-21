"use client";

import React from "react";
import Collapse from "@mui/material/Collapse";
import Box from "@mui/material/Box";
import type { Issue, SelectedRoot } from "../../types/domain";
import type {
  IssueNode,
  NavListAction,
  PublisherNode,
  SeriesNode,
} from "./listTreeUtils";
import SeriesBranch from "./SeriesBranch";
import { NestedRow } from "./NestedNavRow";
import { TextHighlight } from "./TextHighlight";

type PublisherBranchProps = {
  us: boolean;
  publisherNode: PublisherNode;
  showDivider: boolean;
  expanded: boolean;
  selected: boolean;
  isCanonicalSelectedPublisher: boolean;
  selectedPathReady: boolean;
  publisherRouteSelected: boolean;
  seriesNodes?: SeriesNode[];
  issueNodesBySeriesKey: Record<string, IssueNode[]>;
  navStateKey: string;
  activeSeriesKey: string | null;
  selectedIssue?: Issue;
  session?: unknown;
  pushSelection: (event: unknown, item: SelectedRoot, closeOnPhone?: boolean) => void;
  ensureIssueNodesLoaded: (seriesNode: SeriesNode) => Promise<boolean>;
  navScrollContainerRef: React.RefObject<HTMLDivElement | null>;
  isPending: boolean;
  pendingNavigationKey: string | null;
  pendingKeys: Record<string, boolean>;
  navAction: NavListAction | null;
  selectedRowKey: string | null;
  allowAutoRevealFallback: boolean;
  onPriorityPathReady?: () => void;
  filterText: string;
  matchingIssuesBySeries?: Map<string, IssueNode[]>;
  onTogglePublisher: (publisherName: string) => void;
  onPublisherClick: (event: React.MouseEvent<HTMLElement>, publisherName: string) => void;
};

export default function PublisherBranch({
  us,
  publisherNode,
  showDivider,
  expanded,
  selected,
  isCanonicalSelectedPublisher,
  selectedPathReady,
  publisherRouteSelected,
  seriesNodes,
  issueNodesBySeriesKey,
  navStateKey,
  activeSeriesKey,
  selectedIssue,
  session,
  pushSelection,
  ensureIssueNodesLoaded,
  navScrollContainerRef,
  isPending,
  pendingNavigationKey,
  pendingKeys,
  navAction,
  selectedRowKey,
  allowAutoRevealFallback,
  onPriorityPathReady,
  filterText,
  matchingIssuesBySeries,
  onTogglePublisher,
  onPublisherClick,
}: Readonly<PublisherBranchProps>) {
  const publisherName = publisherNode.name || "";
  const bypassSeriesCollapse =
    expanded && selected && !selectedPathReady && isCanonicalSelectedPublisher;

  const seriesBranch = (
    <SeriesBranch
      us={us}
      publisher={publisherNode}
      initialSeriesNodes={seriesNodes}
      initialIssueNodesBySeriesKey={issueNodesBySeriesKey}
      navStateKey={navStateKey}
      activeSeriesKey={activeSeriesKey}
      selectedIssue={selectedIssue}
      session={session}
      pushSelection={pushSelection}
      ensureIssueNodesLoaded={ensureIssueNodesLoaded}
      navScrollContainerRef={navScrollContainerRef}
      navigationPending={isPending}
      pendingNavigationKey={pendingNavigationKey}
      pendingKeys={pendingKeys}
      navAction={navAction}
      selectedRowKey={selectedRowKey}
      deferNonPriorityInitialization={!selectedPathReady}
      deferProgressiveWindowing={!selectedPathReady && isCanonicalSelectedPublisher}
      restoreStoredExpansion={selectedPathReady || !isCanonicalSelectedPublisher}
      collapseStoredExpansion={selected && publisherRouteSelected}
      allowAutoRevealFallback={allowAutoRevealFallback}
      bypassInitialIssueCollapseAnimation={bypassSeriesCollapse}
      onPriorityPathReady={onPriorityPathReady}
      filterText={filterText}
      matchingIssuesBySeries={matchingIssuesBySeries}
    />
  );

  let renderedSeriesBranch: React.ReactNode = (
    <Collapse in={expanded} timeout="auto" unmountOnExit component="div">
      {seriesBranch}
    </Collapse>
  );
  if (bypassSeriesCollapse) {
    renderedSeriesBranch = <Box component="div">{seriesBranch}</Box>;
  }

  return (
    <Box component="li" sx={{ listStyle: "none", m: 0, p: 0 }}>
      <NestedRow
        rowKey={publisherName}
        depth={0}
        showDivider={showDivider}
        navRowKey={publisherName}
        selected={selected}
        label={<TextHighlight text={publisherName} search={filterText} />}
        expanded={expanded}
        pending={
          Boolean(pendingKeys[`publisher:${publisherName}`]) ||
          pendingNavigationKey === publisherName
        }
        disabled={isPending}
        onToggle={onTogglePublisher}
        onClick={onPublisherClick}
      />
      {renderedSeriesBranch}
    </Box>
  );
}
