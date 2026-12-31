"use client";

import React from "react";

type ResolvedImageState = {
  resolvedUrl: string;
  isLoading: boolean;
};

type UseResolvedImageUrlOptions = {
  enabled?: boolean;
};

export function useResolvedImageUrl(
  candidateUrl: string,
  fallbackUrl: string,
  options?: UseResolvedImageUrlOptions
): ResolvedImageState {
  const enabled = options?.enabled ?? true;
  const [state, setState] = React.useState<ResolvedImageState>(() => {
    const nextCandidate = candidateUrl || fallbackUrl;
    if (!nextCandidate || nextCandidate === fallbackUrl) {
      return { resolvedUrl: fallbackUrl, isLoading: false };
    }
    return { resolvedUrl: "", isLoading: true };
  });

  React.useEffect(() => {
    const nextCandidate = candidateUrl || fallbackUrl;
    if (nextCandidate === fallbackUrl) {
      setState({ resolvedUrl: fallbackUrl, isLoading: false });
      return;
    }
    if (!enabled) {
      setState({ resolvedUrl: "", isLoading: true });
      return;
    }

    setState((prev) =>
      prev.resolvedUrl === nextCandidate && !prev.isLoading
        ? prev
        : { resolvedUrl: "", isLoading: true }
    );

    let isCancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!isCancelled) setState({ resolvedUrl: nextCandidate, isLoading: false });
    };
    img.onerror = () => {
      if (!isCancelled) setState({ resolvedUrl: fallbackUrl, isLoading: false });
    };
    img.src = nextCandidate;

    if (img.complete && img.naturalWidth > 0) {
      setState({ resolvedUrl: nextCandidate, isLoading: false });
    }

    return () => {
      isCancelled = true;
    };
  }, [candidateUrl, enabled, fallbackUrl]);

  return state;
}
