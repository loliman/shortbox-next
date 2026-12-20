"use client";

import { useEffect, useState } from "react";
import type { SearchNode } from "./commandGroups";

const MIN_QUERY_LENGTH = 2;

export function usePublicSearch(freetext: string, us: boolean) {
  const [debouncedPattern, setDebouncedPattern] = useState("");
  const [options, setOptions] = useState<SearchNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    const handle = globalThis.setTimeout(() => {
      setDebouncedPattern(freetext.trim());
    }, 250);
    return () => globalThis.clearTimeout(handle);
  }, [freetext]);

  const queryPattern = debouncedPattern;
  const shortQuery = queryPattern.length < MIN_QUERY_LENGTH;

  useEffect(() => {
    if (shortQuery) return;
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return;
      setLoading(true);
      setError(null);
    });

    const params = new URLSearchParams({
      locale: us ? "us" : "de",
      pattern: queryPattern,
    });

    void fetch(`/api/public-search?${params.toString()}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Search request failed: ${response.status}`);
        return (await response.json()) as { items?: SearchNode[] };
      })
      .then((payload) => {
        if (controller.signal.aborted) return;
        setOptions(
          (payload.items ?? [])
            .filter((node): node is SearchNode => Boolean(node?.label && node?.url))
            .slice(0, 50)
        );
      })
      .catch((nextError) => {
        if (controller.signal.aborted) return;
        setOptions([]);
        setError(nextError);
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [queryPattern, shortQuery, us]);

  return {
    shortQuery,
    resolvedOptions: shortQuery ? [] : options,
    resolvedLoading: shortQuery ? false : loading,
    resolvedError: shortQuery ? null : error,
  };
}
