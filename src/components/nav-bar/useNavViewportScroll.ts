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

function getInitialViewportKey(
  navStateKey: string,
  selectedRowKey: string | null,
  initialViewportSelection: InitialViewportSelection
): string {
  return `${navStateKey}|${selectedRowKey || ""}|${getInitialViewportSelectionSignature(initialViewportSelection)}`;
}

function applyInitialViewportSelection(input: {
  drawerOpen: boolean;
  container: HTMLDivElement | null;
  canUseInitialViewportModel: boolean;
  initialViewportSelection: InitialViewportSelection | null;
  navStateKey: string;
  selectedRowKey: string | null;
  initialViewportAppliedKeyRef: { current: string | null };
  scrollRowIntoView: (rowKey: string, force?: boolean, behavior?: ScrollBehavior) => boolean;
}) {
  if (!input.drawerOpen || !input.canUseInitialViewportModel) return false;
  if (!input.container || !input.initialViewportSelection) return false;
  if (input.container.clientHeight <= 0) return false;

  const initialViewportKey = getInitialViewportKey(
    input.navStateKey,
    input.selectedRowKey,
    input.initialViewportSelection
  );
  if (input.initialViewportAppliedKeyRef.current === initialViewportKey) return true;

  const resolvedByExactRow = input.selectedRowKey
    ? input.scrollRowIntoView(input.selectedRowKey, true, "auto")
    : false;

  if (!resolvedByExactRow) {
    input.container.scrollTop = getInitialViewportScrollTop(
      input.initialViewportSelection,
      input.container.clientHeight
    );
    if (input.selectedRowKey) {
      return false;
    }
  }

  input.initialViewportAppliedKeyRef.current = initialViewportKey;
  return true;
}

interface UseNavViewportScrollInput {
  navStateKey: string;
  navScrollContainerRef: React.RefObject<HTMLDivElement | null>;
  listRef: React.RefObject<HTMLUListElement | null>;
  drawerOpen: boolean;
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
    drawerOpen,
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

      let row = container.querySelector<HTMLElement>(
        `[data-nav-row-key="${CSS.escape(rowKey)}"]`
      );
      if (!row && rowKey === selectedRowKey) {
        row = container.querySelector<HTMLElement>(
          ".MuiListItemButton-root.Mui-selected[data-nav-issue-number]"
        );
        if (!row) {
          const selectedRows = container.querySelectorAll<HTMLElement>(
            ".MuiListItemButton-root.Mui-selected"
          );
          row = selectedRows.length > 0 ? selectedRows[selectedRows.length - 1] : null;
        }
      }
      if (!row) return false;
      if (!force && isElementVisibleInContainer(row, container)) return true;

      scrollNavElementIntoView(row, container, { behavior });
      return true;
    },
    [navScrollContainerRef, selectedRowKey]
  );

  React.useLayoutEffect(() => {
    const initialViewportApplied = applyInitialViewportSelection({
      drawerOpen,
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
    drawerOpen,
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
    if (!drawerOpen) {
      initialViewportAppliedKeyRef.current = null;
      publisherAutoRevealKeyRef.current = null;
      return;
    }
    if (!canUseInitialViewportModel || !initialViewportSelection || !selectedRowKey) {
      return;
    }

    const container = navScrollContainerRef.current;
    const listElement = listRef.current;
    if (!container) return;

    let cancelled = false;
    let settleTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
    let maxTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
    let rafId = 0;

    const cancelAutoScroll = () => {
      cancelled = true;
      if (rafId) globalThis.cancelAnimationFrame(rafId);
      if (settleTimer) globalThis.clearTimeout(settleTimer);
      if (maxTimer) globalThis.clearTimeout(maxTimer);
    };

    const recenterSelectedRow = () => {
      if (cancelled) return;
      if (container.clientHeight <= 0) return;

      const resolved = scrollRowIntoView(selectedRowKey, true, "auto");
      if (resolved) {
        initialViewportAppliedKeyRef.current = getInitialViewportKey(
          navStateKey,
          selectedRowKey,
          initialViewportSelection
        );
        setSelectedPathReady(true);
      }
    };

    const scheduleRecenter = () => {
      if (cancelled) return;
      if (rafId) globalThis.cancelAnimationFrame(rafId);
      rafId = globalThis.requestAnimationFrame(() => {
        recenterSelectedRow();
      });

      if (settleTimer) globalThis.clearTimeout(settleTimer);
      settleTimer = globalThis.setTimeout(() => {
        recenterSelectedRow();
        cancelAutoScroll();
      }, 350);
    };

    // Stop auto-centering immediately if the user starts scrolling manually.
    container.addEventListener("wheel", cancelAutoScroll, { passive: true, once: true });
    container.addEventListener("touchstart", cancelAutoScroll, { passive: true, once: true });
    container.addEventListener("pointerdown", cancelAutoScroll, { passive: true, once: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && listElement) {
      resizeObserver = new ResizeObserver(() => {
        scheduleRecenter();
      });
      resizeObserver.observe(listElement);
    }

    scheduleRecenter();
    maxTimer = globalThis.setTimeout(() => {
      cancelAutoScroll();
    }, 2500);

    return () => {
      cancelAutoScroll();
      resizeObserver?.disconnect();
      container.removeEventListener("wheel", cancelAutoScroll);
      container.removeEventListener("touchstart", cancelAutoScroll);
      container.removeEventListener("pointerdown", cancelAutoScroll);
    };
  }, [
    drawerOpen,
    canUseInitialViewportModel,
    initialViewportSelection,
    listRef,
    navStateKey,
    navScrollContainerRef,
    scrollRowIntoView,
    selectedRowKey,
    setSelectedPathReady,
  ]);

  React.useEffect(() => {
    return () => {
      storeScrollTop();
    };
  }, [storeScrollTop]);

  const tryResolveInitialPublisherViewport = React.useCallback(() => {
    if (!drawerOpen) return;
    if (isAwaitingIssueViewport) return;
    if (canUseInitialViewportModel) return;
    if (!selectedPublisherName) return;

    if (selectedRowKey && !isSameEntityName(selectedRowKey, selectedPublisherName)) return;

    const autoRevealKey = `${navStateKey}|publisher|${selectedPublisherName}|${selectedRowKey || ""}`;
    if (publisherAutoRevealKeyRef.current === autoRevealKey) return;

    const container = navScrollContainerRef.current;
    const listElement = listRef.current;
    if (!container || !listElement || container.clientHeight <= 0) return;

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
    drawerOpen,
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
