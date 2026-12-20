"use client";

import React from "react";
import {
  getSeriesKey,
  type IssueNode,
  type PublisherNode,
  type SeriesNode,
} from "./listTreeUtils";

interface UseNavTreeFilterInput {
  navStateKey: string;
  us: boolean;
  filterQuery: string | null;
  routeFilterKind: string | null;
  routeFilterSlug: string | null;
  visiblePublisherNodes: PublisherNode[];
  seriesNodesByPublisher: Record<string, SeriesNode[]>;
  issueNodesBySeriesKey: Record<string, IssueNode[]>;
  expandedPublishers: Record<string, boolean>;
}

export function useNavTreeFilter(input: UseNavTreeFilterInput) {
  const {
    navStateKey,
    us,
    filterQuery,
    routeFilterKind,
    routeFilterSlug,
    visiblePublisherNodes,
    seriesNodesByPublisher,
    issueNodesBySeriesKey,
    expandedPublishers,
  } = input;

  const [filterText, setFilterText] = React.useState("");
  const deferredFilterText = React.useDeferredValue(filterText);
  const [allSeries, setAllSeries] = React.useState<SeriesNode[]>([]);
  const [allSeriesLoaded, setAllSeriesLoaded] = React.useState(false);
  const [loadingAllSeries, setLoadingAllSeries] = React.useState(false);
  const abortControllerRef = React.useRef<AbortController | null>(null);

  // Reset cached allSeries when navStateKey (DE/US or filter state) changes
  React.useEffect(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setAllSeries([]);
    setAllSeriesLoaded(false);
    setLoadingAllSeries(false);
  }, [navStateKey]);

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const lazyLoadAllSeries = React.useCallback(async () => {
    if (allSeriesLoaded || loadingAllSeries) return;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setLoadingAllSeries(true);

    try {
      const params = new URLSearchParams({
        scope: "series",
        us: String(us),
      });
      if (filterQuery) params.set("filter", filterQuery);
      if (routeFilterKind) params.set("routeFilterKind", routeFilterKind);
      if (routeFilterSlug) params.set("routeFilterSlug", routeFilterSlug);

      const response = await fetch(`/api/public-navigation?${params.toString()}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!controller.signal.aborted && response.ok) {
        const payload = (await response.json()) as { items?: SeriesNode[] };
        if (!controller.signal.aborted) {
          setAllSeries(payload.items || []);
          setAllSeriesLoaded(true);
        }
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        console.error("Failed to load all series for filter", e);
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoadingAllSeries(false);
      }
    }
  }, [allSeriesLoaded, loadingAllSeries, us, filterQuery, routeFilterKind, routeFilterSlug]);

  const normalizedQuery = React.useMemo(
    () => deferredFilterText.toLowerCase().trim(),
    [deferredFilterText]
  );

  // Pre-group allSeries by publisher name and index by seriesKey in O(S)
  const { allSeriesByPublisher, seriesByKey } = React.useMemo(() => {
    const byPub: Record<string, SeriesNode[]> = {};
    const byKey = new Map<string, SeriesNode>();
    const sourceSeries =
      allSeries.length > 0 ? allSeries : Object.values(seriesNodesByPublisher).flat();

    for (const seriesNode of sourceSeries) {
      const pubName = seriesNode.publisher?.name || "";
      if (pubName) {
        if (!byPub[pubName]) byPub[pubName] = [];
        byPub[pubName].push(seriesNode);
      }
      byKey.set(getSeriesKey(seriesNode), seriesNode);
    }
    return { allSeriesByPublisher: byPub, seriesByKey: byKey };
  }, [allSeries, seriesNodesByPublisher]);

  const { matchingPublishers, matchingSeriesKeys, matchingIssuesBySeries } = React.useMemo(() => {
    const pubSet = new Set<string>();
    const seriesSet = new Set<string>();
    const issuesMap = new Map<string, IssueNode[]>();

    if (!normalizedQuery) {
      return {
        matchingPublishers: pubSet,
        matchingSeriesKeys: seriesSet,
        matchingIssuesBySeries: issuesMap,
      };
    }

    for (const pub of visiblePublisherNodes) {
      if (pub.name?.toLowerCase().includes(normalizedQuery)) {
        pubSet.add(pub.name);
      }
    }

    for (const [seriesKey, seriesNode] of seriesByKey.entries()) {
      const titleMatches = seriesNode.title?.toLowerCase().includes(normalizedQuery);
      const pubName = seriesNode.publisher?.name || "";
      const pubMatches = pubName.toLowerCase().includes(normalizedQuery);

      if (titleMatches || pubMatches) {
        if (pubName) pubSet.add(pubName);
        seriesSet.add(seriesKey);
      }
    }

    for (const [seriesKey, issues] of Object.entries(issueNodesBySeriesKey)) {
      const matchingIssues = issues.filter(
        (issue) =>
          issue.number?.toLowerCase().includes(normalizedQuery) ||
          issue.title?.toLowerCase().includes(normalizedQuery) ||
          issue.legacy_number?.toLowerCase().includes(normalizedQuery)
      );
      if (matchingIssues.length > 0) {
        issuesMap.set(seriesKey, matchingIssues);
        seriesSet.add(seriesKey);
        const seriesNode = seriesByKey.get(seriesKey);
        if (seriesNode?.publisher?.name) {
          pubSet.add(seriesNode.publisher.name);
        }
      }
    }

    return {
      matchingPublishers: pubSet,
      matchingSeriesKeys: seriesSet,
      matchingIssuesBySeries: issuesMap,
    };
  }, [normalizedQuery, visiblePublisherNodes, seriesByKey, issueNodesBySeriesKey]);

  const filteredPublishers = React.useMemo(() => {
    if (!normalizedQuery) return visiblePublisherNodes;
    return visiblePublisherNodes.filter((pub) => matchingPublishers.has(pub.name || ""));
  }, [visiblePublisherNodes, normalizedQuery, matchingPublishers]);

  const effectiveExpandedPublishers = React.useMemo(() => {
    if (normalizedQuery) {
      const expanded: Record<string, boolean> = {};
      for (const pubName of matchingPublishers) {
        expanded[pubName] = true;
      }
      return expanded;
    }
    return expandedPublishers;
  }, [expandedPublishers, normalizedQuery, matchingPublishers]);

  const seriesNodesByPublisherFiltered = React.useMemo(() => {
    const result: Record<string, SeriesNode[]> = {};
    for (const pub of visiblePublisherNodes) {
      const pubName = pub.name || "";
      const defaultSeries = seriesNodesByPublisher[pubName] || [];
      if (!normalizedQuery) {
        result[pubName] = defaultSeries;
        continue;
      }

      const candidateSeries =
        allSeries.length > 0 ? allSeriesByPublisher[pubName] || [] : defaultSeries;
      const pubMatches = pubName.toLowerCase().includes(normalizedQuery);

      result[pubName] = pubMatches
        ? candidateSeries
        : candidateSeries.filter(
            (s) =>
              s.title?.toLowerCase().includes(normalizedQuery) ||
              matchingSeriesKeys.has(getSeriesKey(s))
          );
    }
    return result;
  }, [
    visiblePublisherNodes,
    seriesNodesByPublisher,
    normalizedQuery,
    allSeries.length,
    allSeriesByPublisher,
    matchingSeriesKeys,
  ]);

  return {
    filterText,
    setFilterText,
    lazyLoadAllSeries,
    filteredPublishers,
    effectiveExpandedPublishers,
    seriesNodesByPublisherFiltered,
    matchingIssuesBySeries,
  };
}
