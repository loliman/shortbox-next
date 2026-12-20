"use client";

import React from "react";
import {
  getInitialViewportScrollTop,
  type InitialViewportSelection,
} from "./branchWindowing";
import { getInitialViewportSelectionSignature } from "./listState";
import {
  isElementVisibleInContainer,
  isSameEntityName,
  scrollNavElementIntoView,
} from "./listTreeUtils";
import { readNavScrollTop, writeNavScrollTop } from "./navStateStorage";

function applyInitialViewportSelection(input: {
  container: HTMLDivElement | null;
  canUseInitialViewportModel: boolean;
  initialViewportSelection: InitialViewportSelection | null;
  navStateKey: string;
  selectedRowKey: string | null;
  initialViewportAppliedKeyRef: { current: string | null };
  scrollRowIntoView: (rowKey: string, force?: boolean, behavior?: ScrollBehavior) => boolean;
}) {
  if (!input.canUseInitialViewportModel) return false;
  if (!input.container || !input.initialViewportSelection) return true;

  const initialViewportKey = `${input.navStateKey}|${input.selectedRowKey || ""}|${getInitialViewportSelectionSignature(input.initialViewportSelection)}`;
  if (input.initialViewportAppliedKeyRef.current === initialViewportKey) return true;

  const resolvedByExactRow = input.selectedRowKey
    ? input.scrollRowIntoView(input.selectedRowKey, true, "auto")
    : false;

  if (!resolvedByExactRow) {
    input.container.scrollTop = getInitialViewportScrollTop(
      input.initialViewportSelection,
      input.container.clientHeight
    );
  }

  input.initialViewportAppliedKeyRef.current = initialViewportKey;
  return true;
}

interface UseNavViewportScrollInput {
  navStateKey: string;
  navScrollContainerRef: React.RefObject<HTMLDivElement | null>;
  listRef: React.RefObject<HTMLUListElement | null>;
  canUseInitialViewportModel: boolean;
  initialViewportSelection: InitialViewportSelection | null;
  selectedRowKey: string | null;
  selectedPathReady: boolean;
  setSelectedPathReady: React.Dispatch<React.SetStateAction<boolean>>;
  visiblePublisherCount: number;
  isAwaitingIssueViewport: boolean;
  selectedPublisherName: string;
  selectedSeriesKey: string | null;
}

export function useNavViewportScroll(input: UseNavViewportScrollInput) {
  const {
    navStateKey,
    navScrollContainerRef,
    listRef,
    canUseInitialViewportModel,
    initialViewportSelection,
    selectedRowKey,
    selectedPathReady,
    setSelectedPathReady,
    visiblePublisherCount,
    isAwaitingIssueViewport,
    selectedPublisherName,
    selectedSeriesKey,
  } = input;

  const initialViewportAppliedKeyRef = React.useRef<string | null>(null);
  const publisherAutoRevealKeyRef = React.useRef<string | null>(null);

  const storeScrollTop = React.useCallback(() => {
    const container = navScrollContainerRef.current;
    if (container) {
      writeNavScrollTop(navStateKey, container.scrollTop);
      return;
    }

    const listElement = listRef.current;
    if (listElement) {
      writeNavScrollTop(navStateKey, listElement.scrollTop);
    }
  }, [navStateKey, navScrollContainerRef, listRef]);

  const scrollRowIntoView = React.useCallback(
    (rowKey: string, force = false, behavior?: ScrollBehavior) => {
      const container = navScrollContainerRef.current;
      if (!container) return false;

      const row = container.querySelector<HTMLElement>(
        `[data-nav-row-key="${CSS.escape(rowKey)}"]`
      );
      if (!row) return false;
      if (!force && isElementVisibleInContainer(row, container)) return true;

      scrollNavElementIntoView(row, container, { behavior });
      return true;
    },
    [navScrollContainerRef]
  );

  React.useLayoutEffect(() => {
    const initialViewportApplied = applyInitialViewportSelection({
      container: navScrollContainerRef.current,
      canUseInitialViewportModel,
      initialViewportSelection,
      navStateKey,
      selectedRowKey,
      initialViewportAppliedKeyRef,
      scrollRowIntoView,
    });

    if (initialViewportApplied) {
      if (!selectedPathReady) {
        setSelectedPathReady(true);
      }
      return;
    }

    if (selectedRowKey) return;

    const targetScrollTop = readNavScrollTop(navStateKey);
    const container = navScrollContainerRef.current;
    if (container) container.scrollTop = targetScrollTop;

    const listElement = listRef.current;
    if (listElement) listElement.scrollTop = targetScrollTop;
  }, [
    canUseInitialViewportModel,
    initialViewportSelection,
    navStateKey,
    scrollRowIntoView,
    selectedPathReady,
    selectedRowKey,
    visiblePublisherCount,
    navScrollContainerRef,
    listRef,
    setSelectedPathReady,
  ]);

  React.useEffect(() => {
    return () => {
      storeScrollTop();
    };
  }, [storeScrollTop]);

  const tryResolveInitialPublisherViewport = React.useCallback(() => {
    if (isAwaitingIssueViewport) return;
    if (canUseInitialViewportModel) return;
    if (!selectedPublisherName) return;

    if (selectedRowKey && !isSameEntityName(selectedRowKey, selectedPublisherName)) return;

    const autoRevealKey = `${navStateKey}|publisher|${selectedPublisherName}|${selectedRowKey || ""}`;
    if (publisherAutoRevealKeyRef.current === autoRevealKey) return;

    const container = navScrollContainerRef.current;
    const listElement = listRef.current;
    if (!container || !listElement) return;

    const selectedRow = Array.from(
      listElement.querySelectorAll<HTMLElement>("[data-nav-row-key]")
    ).find((element) => isSameEntityName(element.dataset.navRowKey, selectedPublisherName));
    if (!selectedRow) return;
    if (isElementVisibleInContainer(selectedRow, container)) {
      publisherAutoRevealKeyRef.current = autoRevealKey;
      if (!selectedSeriesKey) {
        setSelectedPathReady(true);
      }
      return;
    }

    scrollNavElementIntoView(selectedRow, container, { behavior: "auto" });
    publisherAutoRevealKeyRef.current = autoRevealKey;
    if (!selectedSeriesKey) {
      setSelectedPathReady(true);
    }
  }, [
    canUseInitialViewportModel,
    isAwaitingIssueViewport,
    navStateKey,
    selectedPublisherName,
    selectedRowKey,
    selectedSeriesKey,
    navScrollContainerRef,
    listRef,
    setSelectedPathReady,
  ]);

  React.useLayoutEffect(() => {
    tryResolveInitialPublisherViewport();
  }, [tryResolveInitialPublisherViewport, visiblePublisherCount]);

  return {
    storeScrollTop,
    scrollRowIntoView,
  };
}
