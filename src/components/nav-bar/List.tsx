"use client";

import React from "react";
import Collapse from "@mui/material/Collapse";
import Box from "@mui/material/Box";
import { generateSeoUrl } from "../../lib/routes/hierarchy";
import { buildRouteHref } from "../generic/routeHref";
import type { SelectedRoot } from "../../types/domain";
import {
  getSeriesKey,
  type NavListAction,
  getSelectedPublisherName,
  getSelectedSeriesKey,
  isSameEntityName,
  type IssueNode,
  type PublisherNode,
  type SeriesNode,
} from "./listTreeUtils";
import type { InitialViewportSelection } from "./branchWindowing";
import {
  buildExpandedPublishers,
  buildNavStateKey,
  buildPendingNavigationKey,
  getInitialViewportSelection,
  getSelectedContext,
  getSelectedIssueIndex,
  getSelectedSeriesIndex,
  resolveCanonicalPublisherName,
} from "./listState";
import { markNavPerf, measureNavPerf, printNavPerfSummary } from "./navPerfDebug";
import NavDrawer from "./NavDrawer";
import SeriesBranch from "./SeriesBranch";
import { NestedEmptyRow, NestedRow } from "./NestedNavRow";
import { usePendingNavigation } from "../generic/usePendingNavigation";
import { useNavigationFeedbackContext } from "../generic/AppContext";
import {
  hasNavExpansionState,
  readNavExpansionState,
  writeNavExpansionState,
} from "./navStateStorage";
import {
  readCachedIssues,
  readCachedSeries,
  writeCachedIssues,
  writeCachedSeries,
} from "./navDataCache";
import NavLoadingPlaceholder from "./NavLoadingPlaceholder";
import { TextHighlight } from "./TextHighlight";
import { useNavTreeFilter } from "./useNavTreeFilter";
import { useNavViewportScroll } from "./useNavViewportScroll";

interface ListProps {
  initialPublisherNodes?: PublisherNode[];
  initialSeriesNodesByPublisher?: Record<string, SeriesNode[]>;
  initialIssueNodesBySeriesKey?: Record<string, IssueNode[]>;
  drawerOpen?: boolean;
  toggleDrawer?: () => void;
  temporaryDrawer: boolean;
  phonePortrait: boolean;
  query?: {
    filter?: string | null;
    routeFilterKind?: string | null;
    routeFilterSlug?: string | null;
    navOpen?: string | null;
    navPublisher?: string | null;
    navSeries?: string | null;
  } | null;
  selected: SelectedRoot;
  session?: unknown;
  us?: boolean;
  loading?: boolean;
  [key: string]: unknown;
}

export default function List(props: Readonly<ListProps>) {
  const { isPending, push } = usePendingNavigation();
  const navigationFeedback = useNavigationFeedbackContext();
  const { drawerOpen, toggleDrawer } = props;
  const temporaryDrawer = props.temporaryDrawer;
  const filterQuery = props.query?.filter ?? null;
  const routeFilterKind = props.query?.routeFilterKind ?? null;
  const routeFilterSlug = props.query?.routeFilterSlug ?? null;
  const us = Boolean(props.us);
  const loading = Boolean(props.loading);
  const navStateKey = React.useMemo(
    () => buildNavStateKey({ us, filterQuery, routeFilterKind, routeFilterSlug }),
    [us, filterQuery, routeFilterKind, routeFilterSlug]
  );
  const phonePortrait = props.phonePortrait;
  const listRef = React.useRef<HTMLUListElement | null>(null);
  const navScrollContainerRef = React.useRef<HTMLDivElement | null>(null);

  const selectedPublisherName = getSelectedPublisherName(props.selected);
  const selectedSeriesKey = getSelectedSeriesKey(props.selected);
  const selectedRowKey = React.useMemo(
    () => buildPendingNavigationKey(props.selected) || null,
    [props.selected]
  );
  const selectedIssue = props.selected?.issue;
  const visiblePublisherNodes = React.useMemo(
    () => props.initialPublisherNodes || [],
    [props.initialPublisherNodes]
  );
  const [expandedPublishers, setExpandedPublishers] = React.useState<Record<string, boolean>>(
    () => {
      if (!selectedPublisherName) return {};
      const canonicalPublisherName =
        (props.initialPublisherNodes || []).find((node) =>
          isSameEntityName(node.name, selectedPublisherName)
        )?.name || selectedPublisherName;
      return buildExpandedPublishers(canonicalPublisherName ? [canonicalPublisherName] : []);
    }
  );

  const [publisherExpansionReady, setPublisherExpansionReady] = React.useState(false);
  const [pendingKeys, setPendingKeys] = React.useState<Record<string, boolean>>({});
  const inFlightRequestsRef = React.useRef<Map<string, Promise<boolean>>>(new Map());
  const [pendingNavigationKey, setPendingNavigationKey] = React.useState<string | null>(null);
  const [navAction, setNavAction] = React.useState<NavListAction | null>(null);
  const [selectedPathReady, setSelectedPathReady] = React.useState(() => !selectedPublisherName);
  const navActionTokenRef = React.useRef(0);
  const selectedPathInitKeyRef = React.useRef<string | null>(null);
  const deferredExpandedPublishersRef = React.useRef<Record<string, boolean> | null>(null);
  const deferredPublisherRestoreCompensationRef = React.useRef<{
    anchorTop: number;
    publisherName: string;
  } | null>(null);

  const [seriesNodesByPublisher, setSeriesNodesByPublisher] = React.useState<
    Record<string, SeriesNode[]>
  >(() => {
    const nextState: Record<string, SeriesNode[]> = props.initialSeriesNodesByPublisher
      ? { ...props.initialSeriesNodesByPublisher }
      : {};
    if (selectedPublisherName && !nextState[selectedPublisherName]) {
      const cachedSelectedSeries = readCachedSeries(navStateKey, selectedPublisherName);
      if (cachedSelectedSeries) {
        nextState[selectedPublisherName] = cachedSelectedSeries;
      }
    }
    for (const publisherName of Object.keys(nextState)) {
      writeCachedSeries(navStateKey, publisherName, nextState[publisherName] || []);
    }
    return nextState;
  });

  const [issueNodesBySeriesKey, setIssueNodesBySeriesKey] = React.useState<
    Record<string, IssueNode[]>
  >(() => {
    const nextState: Record<string, IssueNode[]> = props.initialIssueNodesBySeriesKey
      ? { ...props.initialIssueNodesBySeriesKey }
      : {};
    if (selectedSeriesKey && !nextState[selectedSeriesKey]) {
      const cachedSelectedIssues = readCachedIssues(navStateKey, selectedSeriesKey);
      if (cachedSelectedIssues) {
        nextState[selectedSeriesKey] = cachedSelectedIssues;
      }
    }
    for (const seriesKey of Object.keys(nextState)) {
      writeCachedIssues(navStateKey, seriesKey, nextState[seriesKey] || []);
    }
    return nextState;
  });

  const {
    filterText,
    setFilterText,
    lazyLoadAllSeries,
    filteredPublishers,
    effectiveExpandedPublishers,
    seriesNodesByPublisherFiltered,
    matchingIssuesBySeries,
  } = useNavTreeFilter({
    navStateKey,
    us,
    filterQuery,
    routeFilterKind,
    routeFilterSlug,
    visiblePublisherNodes,
    seriesNodesByPublisher,
    issueNodesBySeriesKey,
    expandedPublishers,
  });

  const canonicalSelectedPublisherName = React.useMemo(
    () => resolveCanonicalPublisherName(visiblePublisherNodes, selectedPublisherName),
    [selectedPublisherName, visiblePublisherNodes]
  );
  const selectedPublisherIndex = React.useMemo(() => {
    if (!canonicalSelectedPublisherName) return -1;
    return visiblePublisherNodes.findIndex((node) =>
      isSameEntityName(node.name, canonicalSelectedPublisherName)
    );
  }, [canonicalSelectedPublisherName, visiblePublisherNodes]);
  const selectedSeriesNodes = React.useMemo(() => {
    if (!canonicalSelectedPublisherName) return null;
    return seriesNodesByPublisher[canonicalSelectedPublisherName] || null;
  }, [canonicalSelectedPublisherName, seriesNodesByPublisher]);
  const selectedSeriesIndex = React.useMemo(
    () => getSelectedSeriesIndex(selectedSeriesKey, selectedSeriesNodes),
    [selectedSeriesKey, selectedSeriesNodes]
  );
  const selectedIssueNodes = React.useMemo(() => {
    if (!selectedSeriesKey) return null;
    return issueNodesBySeriesKey[selectedSeriesKey] ?? null;
  }, [issueNodesBySeriesKey, selectedSeriesKey]);
  const selectedIssueIndex = React.useMemo(
    () => getSelectedIssueIndex({ selectedIssue, selectedSeriesKey, selectedIssueNodes }),
    [selectedIssue, selectedIssueNodes, selectedSeriesKey]
  );
  const isAwaitingIssueViewport = Boolean(
    selectedIssue &&
      selectedSeriesKey &&
      selectedSeriesIndex >= 0 &&
      selectedIssueNodes == null
  );
  const isIssueViewportMiss = Boolean(
    selectedIssue &&
      selectedSeriesKey &&
      selectedSeriesIndex >= 0 &&
      selectedIssueNodes &&
      selectedIssueIndex < 0
  );

  const initialViewportSelection = React.useMemo<InitialViewportSelection | null>(
    () =>
      getInitialViewportSelection({
        selectedPublisherIndex,
        selectedIssue,
        selectedSeriesNodes,
        selectedSeriesIndex,
        selectedSeriesKey,
        selectedIssueNodes,
        selectedIssueIndex,
      }),
    [
      selectedIssue,
      selectedIssueIndex,
      selectedIssueNodes,
      selectedPublisherIndex,
      selectedSeriesIndex,
      selectedSeriesKey,
      selectedSeriesNodes,
    ]
  );
  const canUseInitialViewportModel = Boolean(selectedRowKey && initialViewportSelection);
  const allowAutoRevealFallback =
    !canUseInitialViewportModel && !isAwaitingIssueViewport ? true : isIssueViewportMiss;
  const navigationUiLoading = loading;

  const { storeScrollTop, scrollRowIntoView } = useNavViewportScroll({
    navStateKey,
    navScrollContainerRef,
    listRef,
    canUseInitialViewportModel,
    initialViewportSelection,
    selectedRowKey,
    selectedPathReady,
    setSelectedPathReady,
    visiblePublisherCount: visiblePublisherNodes.length,
    isAwaitingIssueViewport,
    selectedPublisherName,
    selectedSeriesKey,
  });

  React.useEffect(() => {
    setSelectedPathReady(!selectedPublisherName);
    const selectedPathInitKey = [
      navStateKey,
      selectedPublisherName || "",
      selectedSeriesKey || "",
      selectedRowKey || "",
    ].join("|");
    selectedPathInitKeyRef.current = selectedPathInitKey;
    if (selectedPublisherName) {
      markNavPerf("selected-path:init:start", {
        publisher: selectedPublisherName,
        seriesKey: selectedSeriesKey,
        rowKey: selectedRowKey,
      });
    }
  }, [navStateKey, selectedPublisherName, selectedSeriesKey, selectedRowKey]);

  React.useEffect(() => {
    if (!selectedPathReady || !selectedPublisherName) return;
    if (!selectedPathInitKeyRef.current) return;

    markNavPerf("selected-path:init:ready", {
      publisher: canonicalSelectedPublisherName || selectedPublisherName,
      seriesKey: selectedSeriesKey,
      rowKey: selectedRowKey,
    });
    measureNavPerf(
      "selected-path:init",
      "selected-path:init:start",
      "selected-path:init:ready"
    );
    printNavPerfSummary("selected-path-ready");
  }, [
    canonicalSelectedPublisherName,
    selectedPathReady,
    selectedPublisherName,
    selectedRowKey,
    selectedSeriesKey,
  ]);

  React.useLayoutEffect(() => {
    const storedExpansion = readNavExpansionState(navStateKey);
    const hasStoredExpansion = hasNavExpansionState(navStateKey);

    const canonicalPublisherName = selectedPublisherName
      ? (visiblePublisherNodes.find((n) => isSameEntityName(n.name, selectedPublisherName))
          ?.name ?? selectedPublisherName)
      : "";

    const requiredExpansion = buildExpandedPublishers(
      canonicalPublisherName ? [canonicalPublisherName] : []
    );

    let normalizedStored = storedExpansion;
    if (hasStoredExpansion && visiblePublisherNodes.length > 0) {
      normalizedStored = Object.fromEntries(
        Object.entries(storedExpansion).map(([key, value]) => {
          const canonical = visiblePublisherNodes.find((n) => isSameEntityName(n.name, key));
          return [canonical?.name ?? key, value] as const;
        })
      );
    }
    deferredExpandedPublishersRef.current = normalizedStored;

    let nextExpandedPublishers = requiredExpansion;
    if (!selectedPublisherName && hasStoredExpansion) {
      nextExpandedPublishers = { ...normalizedStored, ...requiredExpansion };
    }
    setExpandedPublishers(nextExpandedPublishers);
    setPublisherExpansionReady(true);
  }, [navStateKey, selectedPublisherName, visiblePublisherNodes]);

  React.useLayoutEffect(() => {
    if (!selectedPathReady) return;
    const deferredExpandedPublishers = deferredExpandedPublishersRef.current;
    if (!deferredExpandedPublishers) return;

    const container = navScrollContainerRef.current;
    const selectedPublisherRow = canonicalSelectedPublisherName
      ? container?.querySelector<HTMLElement>(
          `[data-nav-row-key="${CSS.escape(canonicalSelectedPublisherName)}"]`
        ) || null
      : null;

    deferredPublisherRestoreCompensationRef.current =
      container && selectedPublisherRow && canonicalSelectedPublisherName
        ? {
            publisherName: canonicalSelectedPublisherName,
            anchorTop:
              selectedPublisherRow.getBoundingClientRect().top -
              container.getBoundingClientRect().top,
          }
        : null;

    setExpandedPublishers((prev) => ({ ...deferredExpandedPublishers, ...prev }));
    deferredExpandedPublishersRef.current = null;
  }, [canonicalSelectedPublisherName, selectedPathReady]);

  React.useLayoutEffect(() => {
    const pendingCompensation = deferredPublisherRestoreCompensationRef.current;
    if (!pendingCompensation) return;

    const container = navScrollContainerRef.current;
    if (!container) {
      deferredPublisherRestoreCompensationRef.current = null;
      return;
    }

    const selectedPublisherRow = container.querySelector<HTMLElement>(
      `[data-nav-row-key="${CSS.escape(pendingCompensation.publisherName)}"]`
    );
    if (!selectedPublisherRow) {
      deferredPublisherRestoreCompensationRef.current = null;
      return;
    }

    const nextAnchorTop =
      selectedPublisherRow.getBoundingClientRect().top - container.getBoundingClientRect().top;
    const delta = nextAnchorTop - pendingCompensation.anchorTop;
    if (delta !== 0) {
      container.scrollTop += delta;
    }
    deferredPublisherRestoreCompensationRef.current = null;
  }, [expandedPublishers]);

  React.useEffect(() => {
    if (!publisherExpansionReady) return;
    writeNavExpansionState(navStateKey, expandedPublishers);
  }, [expandedPublishers, navStateKey, publisherExpansionReady]);

  React.useLayoutEffect(() => {
    setSeriesNodesByPublisher((prev) => {
      const nextState = { ...prev };
      for (const [publisherName, seriesNodes] of Object.entries(
        props.initialSeriesNodesByPublisher || {}
      )) {
        nextState[publisherName] = seriesNodes;
        writeCachedSeries(navStateKey, publisherName, seriesNodes);
      }
      return nextState;
    });
  }, [props.initialSeriesNodesByPublisher, navStateKey]);

  React.useLayoutEffect(() => {
    if (!selectedPublisherName) return;
    if (seriesNodesByPublisher[selectedPublisherName]) return;

    const cachedSelectedSeries = readCachedSeries(navStateKey, selectedPublisherName);
    if (!cachedSelectedSeries) return;

    setSeriesNodesByPublisher((prev) =>
      prev[selectedPublisherName]
        ? prev
        : { ...prev, [selectedPublisherName]: cachedSelectedSeries }
    );
  }, [navStateKey, selectedPublisherName, seriesNodesByPublisher]);

  React.useLayoutEffect(() => {
    setIssueNodesBySeriesKey((prev) => {
      const nextState = { ...prev };
      for (const [seriesKey, issueNodes] of Object.entries(
        props.initialIssueNodesBySeriesKey || {}
      )) {
        nextState[seriesKey] = issueNodes;
        writeCachedIssues(navStateKey, seriesKey, issueNodes);
      }
      return nextState;
    });
  }, [props.initialIssueNodesBySeriesKey, navStateKey]);

  React.useLayoutEffect(() => {
    if (!selectedSeriesKey) return;
    if (issueNodesBySeriesKey[selectedSeriesKey]) return;

    const cachedSelectedIssues = readCachedIssues(navStateKey, selectedSeriesKey);
    if (!cachedSelectedIssues) return;

    setIssueNodesBySeriesKey((prev) =>
      prev[selectedSeriesKey] ? prev : { ...prev, [selectedSeriesKey]: cachedSelectedIssues }
    );
  }, [issueNodesBySeriesKey, navStateKey, selectedSeriesKey]);

  React.useEffect(() => {
    if (isPending) return;
    setPendingKeys({});
    setPendingNavigationKey(null);
  }, [isPending]);

  React.useEffect(() => {
    navigationFeedback.setNavigationUiLoading(navigationUiLoading);
    return () => {
      navigationFeedback.setNavigationUiLoading(false);
    };
  }, [navigationFeedback, navigationUiLoading]);

  const handleSelectedPathReady = React.useCallback(() => {
    markNavPerf("selected-path:priority-ready", {
      publisher: canonicalSelectedPublisherName || selectedPublisherName,
      seriesKey: selectedSeriesKey,
      rowKey: selectedRowKey,
    });
    measureNavPerf(
      "selected-path:priority",
      "selected-path:init:start",
      "selected-path:priority-ready"
    );
    setSelectedPathReady(true);
  }, [canonicalSelectedPublisherName, selectedPublisherName, selectedRowKey, selectedSeriesKey]);

  const updateNavOpenState = React.useCallback(
    async (publisherName: string) => {
      if (seriesNodesByPublisher[publisherName]) return true;
      const cached = readCachedSeries(navStateKey, publisherName);
      if (cached) {
        markNavPerf("publisher-series:cache-hit", {
          publisher: publisherName,
          count: cached.length,
        });
        setSeriesNodesByPublisher((prev) =>
          prev[publisherName] ? prev : { ...prev, [publisherName]: cached }
        );
        return true;
      }

      const pendingKey = `publisher:${publisherName}`;
      const existingRequest = inFlightRequestsRef.current.get(pendingKey);
      if (existingRequest) return existingRequest;

      setPendingKeys((prev) => ({ ...prev, [pendingKey]: true }));
      markNavPerf("publisher-series:fetch:start", { publisher: publisherName });

      const requestPromise = (async () => {
        try {
          const params = new URLSearchParams({
            scope: "series",
            publisher: publisherName,
            us: String(us),
          });
          if (filterQuery) params.set("filter", filterQuery);
          if (routeFilterKind) params.set("routeFilterKind", routeFilterKind);
          if (routeFilterSlug) params.set("routeFilterSlug", routeFilterSlug);
          const response = await fetch(`/api/public-navigation?${params.toString()}`, {
            cache: "no-store",
          });
          if (!response.ok) return false;
          const payload = (await response.json()) as { items?: SeriesNode[] };
          const seriesNodes = payload.items || [];
          markNavPerf("publisher-series:fetch:end", {
            publisher: publisherName,
            count: seriesNodes.length,
          });
          measureNavPerf(
            "publisher-series:fetch",
            "publisher-series:fetch:start",
            "publisher-series:fetch:end",
            { publisher: publisherName }
          );
          writeCachedSeries(navStateKey, publisherName, seriesNodes);
          setSeriesNodesByPublisher((prev) => ({ ...prev, [publisherName]: seriesNodes }));
          return true;
        } catch (err) {
          console.error(`Failed to load series for publisher ${publisherName}`, err);
          return false;
        } finally {
          inFlightRequestsRef.current.delete(pendingKey);
          setPendingKeys((prev) => {
            if (!prev[pendingKey]) return prev;
            const next = { ...prev };
            delete next[pendingKey];
            return next;
          });
        }
      })();

      inFlightRequestsRef.current.set(pendingKey, requestPromise);
      return requestPromise;
    },
    [seriesNodesByPublisher, navStateKey, us, filterQuery, routeFilterKind, routeFilterSlug]
  );

  const ensureIssueNodesLoaded = React.useCallback(
    async (seriesNode: SeriesNode) => {
      const publisherName = seriesNode.publisher?.name || "";
      const seriesTitle = seriesNode.title || "";
      const seriesKey = getSeriesKey(seriesNode);
      if (issueNodesBySeriesKey[seriesKey]) return true;
      const cached = readCachedIssues(navStateKey, seriesKey);
      if (cached) {
        markNavPerf("series-issues:cache-hit", {
          publisher: publisherName,
          seriesKey,
          count: cached.length,
        });
        setIssueNodesBySeriesKey((prev) =>
          prev[seriesKey] ? prev : { ...prev, [seriesKey]: cached }
        );
        return true;
      }

      const pendingKey = `series:${publisherName}:${seriesKey}`;
      const existingRequest = inFlightRequestsRef.current.get(pendingKey);
      if (existingRequest) return existingRequest;

      setPendingKeys((prev) => ({ ...prev, [pendingKey]: true }));
      markNavPerf("series-issues:fetch:start", { publisher: publisherName, seriesKey });

      const requestPromise = (async () => {
        try {
          const params = new URLSearchParams({
            scope: "issues",
            publisher: publisherName,
            series: seriesTitle,
            volume: String(seriesNode.volume ?? 0),
            us: String(us),
          });
          if (Number(seriesNode.startyear || 0) > 0) {
            params.set("startyear", String(seriesNode.startyear));
          }
          if (filterQuery) params.set("filter", filterQuery);
          if (routeFilterKind) params.set("routeFilterKind", routeFilterKind);
          if (routeFilterSlug) params.set("routeFilterSlug", routeFilterSlug);
          const response = await fetch(`/api/public-navigation?${params.toString()}`, {
            cache: "no-store",
          });
          if (!response.ok) return false;
          const payload = (await response.json()) as { items?: IssueNode[] };
          const issueNodes = payload.items || [];
          markNavPerf("series-issues:fetch:end", {
            publisher: publisherName,
            seriesKey,
            count: issueNodes.length,
          });
          measureNavPerf(
            "series-issues:fetch",
            "series-issues:fetch:start",
            "series-issues:fetch:end",
            { publisher: publisherName, seriesKey }
          );
          writeCachedIssues(navStateKey, seriesKey, issueNodes);
          setIssueNodesBySeriesKey((prev) => ({ ...prev, [seriesKey]: issueNodes }));
          return true;
        } catch (err) {
          console.error(`Failed to load issues for series ${seriesKey}`, err);
          return false;
        } finally {
          inFlightRequestsRef.current.delete(pendingKey);
          setPendingKeys((prev) => {
            if (!prev[pendingKey]) return prev;
            const next = { ...prev };
            delete next[pendingKey];
            return next;
          });
        }
      })();

      inFlightRequestsRef.current.set(pendingKey, requestPromise);
      return requestPromise;
    },
    [issueNodesBySeriesKey, navStateKey, us, filterQuery, routeFilterKind, routeFilterSlug]
  );

  React.useEffect(() => {
    const expandedPublisherNames = Object.keys(expandedPublishers).filter(
      (publisherName) => expandedPublishers[publisherName]
    );
    const publishersToLoad =
      !canonicalSelectedPublisherName || selectedPathReady
        ? expandedPublisherNames
        : expandedPublisherNames.filter((publisherName) =>
            isSameEntityName(publisherName, canonicalSelectedPublisherName)
          );

    for (const publisherName of publishersToLoad) {
      void updateNavOpenState(publisherName);
    }
  }, [canonicalSelectedPublisherName, expandedPublishers, selectedPathReady, updateNavOpenState]);

  const pushSelection = React.useCallback(
    (_event: unknown, item: SelectedRoot, closeOnPhone = false) => {
      storeScrollTop();
      if (closeOnPhone && phonePortrait) toggleDrawer?.();

      setPendingNavigationKey(buildPendingNavigationKey(item));
      push(
        buildRouteHref(generateSeoUrl(item, us), props.query, {
          expand: null,
          filter: filterQuery,
        })
      );
    },
    [storeScrollTop, phonePortrait, toggleDrawer, push, filterQuery, us, props.query]
  );

  const handleTogglePublisher = React.useCallback(
    (publisherName: string) => {
      const isExpanded = Boolean(expandedPublishers[publisherName]);
      if (isExpanded) {
        setExpandedPublishers((prev) =>
          Object.fromEntries(Object.entries(prev).filter(([key]) => key !== publisherName))
        );
        return;
      }

      void updateNavOpenState(publisherName).then((loaded) => {
        if (!loaded) return;
        setExpandedPublishers((prev) => ({ ...prev, [publisherName]: true }));
      });
    },
    [expandedPublishers, updateNavOpenState]
  );

  const handlePublisherClick = React.useCallback(
    (event: React.MouseEvent<HTMLElement>, publisherName: string) => {
      void updateNavOpenState(publisherName).then((loaded) => {
        if (!loaded) return;
        setExpandedPublishers((prev) => ({ ...prev, [publisherName]: true }));
      });
      pushSelection(event, {
        publisher: {
          name: publisherName,
          us,
        },
      });
    },
    [pushSelection, us, updateNavOpenState]
  );

  const selectedContext = React.useMemo(
    () => getSelectedContext(props.selected, selectedPublisherName, selectedSeriesKey),
    [props.selected, selectedPublisherName, selectedSeriesKey]
  );
  const publisherRouteSelected = Boolean(
    props.selected.publisher && !props.selected.series && !props.selected.issue
  );

  const getNextNavActionToken = React.useCallback(() => {
    navActionTokenRef.current += 1;
    return navActionTokenRef.current;
  }, []);

  const handleScrollToSelected = React.useCallback(async () => {
    if (!selectedRowKey) return;

    if (!canonicalSelectedPublisherName) {
      scrollRowIntoView(selectedRowKey, true);
      return;
    }

    const publisherLoaded = await updateNavOpenState(canonicalSelectedPublisherName);
    if (!publisherLoaded) return;

    setExpandedPublishers((prev) => ({ ...prev, [canonicalSelectedPublisherName]: true }));

    if (!selectedContext.seriesKey) {
      requestAnimationFrame(() => {
        scrollRowIntoView(selectedRowKey, true);
      });
      return;
    }

    setNavAction({
      type: "scrollToSelected",
      token: getNextNavActionToken(),
      publisherName: canonicalSelectedPublisherName,
      seriesKey: selectedContext.seriesKey,
      rowKey: selectedRowKey,
    });
  }, [
    canonicalSelectedPublisherName,
    getNextNavActionToken,
    scrollRowIntoView,
    selectedContext,
    selectedRowKey,
    updateNavOpenState,
  ]);

  let content: React.ReactNode;
  if (loading && filteredPublishers.length === 0) {
    content = <NavLoadingPlaceholder />;
  } else if (filteredPublishers.length === 0) {
    content = <NestedEmptyRow depth={0} message="Keine Einträge vorhanden" />;
  } else {
    content = filteredPublishers.map((publisherNode, index) => {
      const publisherName = publisherNode.name || "";
      const expanded = Boolean(effectiveExpandedPublishers[publisherName]);
      const selected = isSameEntityName(selectedPublisherName, publisherName);
      const isCanonicalSelectedPublisher = isSameEntityName(
        publisherName,
        canonicalSelectedPublisherName
      );
      const bypassSeriesCollapse =
        expanded && selected && !selectedPathReady && isCanonicalSelectedPublisher;
      const seriesBranch = (
        <SeriesBranch
          us={us}
          publisher={publisherNode}
          initialSeriesNodes={seriesNodesByPublisherFiltered[publisherName]}
          initialIssueNodesBySeriesKey={issueNodesBySeriesKey}
          navStateKey={navStateKey}
          activeSeriesKey={selected ? selectedSeriesKey : null}
          selectedIssue={selectedIssue}
          session={props.session}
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
          onPriorityPathReady={isCanonicalSelectedPublisher ? handleSelectedPathReady : undefined}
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
        <Box
          key={publisherName || "publisher-empty"}
          component="li"
          sx={{ listStyle: "none", m: 0, p: 0 }}
        >
          <NestedRow
            rowKey={publisherName}
            depth={0}
            showDivider={index !== 0}
            navRowKey={publisherName}
            selected={selected}
            label={<TextHighlight text={publisherName} search={filterText} />}
            expanded={expanded}
            pending={
              Boolean(pendingKeys[`publisher:${publisherName}`]) ||
              pendingNavigationKey === publisherName
            }
            disabled={isPending}
            onToggle={handleTogglePublisher}
            onClick={handlePublisherClick}
          />
          {renderedSeriesBranch}
        </Box>
      );
    });
  }

  return (
    <NavDrawer
      temporary={temporaryDrawer}
      drawerOpen={drawerOpen}
      toggleDrawer={toggleDrawer}
      navStateKey={navStateKey}
      navScrollContainerRef={navScrollContainerRef}
      listRef={listRef}
      onScrollToSelected={handleScrollToSelected}
      disableScrollToSelected={!selectedRowKey}
      filterValue={filterText}
      onFilterChange={setFilterText}
      onFilterFocus={lazyLoadAllSeries}
    >
      {content}
    </NavDrawer>
  );
}
