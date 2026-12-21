"use client";

import React from "react";
import { getSeriesKey, type IssueNode, type SeriesNode } from "./listTreeUtils";
import {
  readCachedIssues,
  readCachedSeries,
  writeCachedIssues,
  writeCachedSeries,
} from "./navDataCache";
import { markNavPerf, measureNavPerf } from "./navPerfDebug";

type UseNavBranchDataParams = {
  navStateKey: string;
  us: boolean;
  filterQuery: string | null;
  routeFilterKind: string | null;
  routeFilterSlug: string | null;
  initialSeriesNodesByPublisher?: Record<string, SeriesNode[]>;
  initialIssueNodesBySeriesKey?: Record<string, IssueNode[]>;
  selectedPublisherName: string;
  selectedSeriesKey: string | null;
  isPending: boolean;
};

export function useNavBranchData({
  navStateKey,
  us,
  filterQuery,
  routeFilterKind,
  routeFilterSlug,
  initialSeriesNodesByPublisher,
  initialIssueNodesBySeriesKey,
  selectedPublisherName,
  selectedSeriesKey,
  isPending,
}: UseNavBranchDataParams) {
  const [pendingKeys, setPendingKeys] = React.useState<Record<string, boolean>>({});
  const inFlightRequestsRef = React.useRef<Map<string, Promise<boolean>>>(new Map());

  const [seriesNodesByPublisher, setSeriesNodesByPublisher] = React.useState<
    Record<string, SeriesNode[]>
  >(() => {
    const nextState: Record<string, SeriesNode[]> = initialSeriesNodesByPublisher
      ? { ...initialSeriesNodesByPublisher }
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
    const nextState: Record<string, IssueNode[]> = initialIssueNodesBySeriesKey
      ? { ...initialIssueNodesBySeriesKey }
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

  React.useLayoutEffect(() => {
    setSeriesNodesByPublisher((prev) => {
      const nextState = { ...prev };
      for (const [publisherName, seriesNodes] of Object.entries(
        initialSeriesNodesByPublisher || {}
      )) {
        nextState[publisherName] = seriesNodes;
        writeCachedSeries(navStateKey, publisherName, seriesNodes);
      }
      return nextState;
    });
  }, [initialSeriesNodesByPublisher, navStateKey]);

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
        initialIssueNodesBySeriesKey || {}
      )) {
        nextState[seriesKey] = issueNodes;
        writeCachedIssues(navStateKey, seriesKey, issueNodes);
      }
      return nextState;
    });
  }, [initialIssueNodesBySeriesKey, navStateKey]);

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
  }, [isPending]);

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

  return {
    seriesNodesByPublisher,
    issueNodesBySeriesKey,
    pendingKeys,
    updateNavOpenState,
    ensureIssueNodesLoaded,
  };
}
