"use client";

import React from "react";

const DEFAULT_MOBILE_BOTTOM_BAR_HEIGHT = 64;
const MOBILE_BOTTOM_BAR_SELECTOR = '[data-testid="mobile-bottom-bar"]';

function getBottomBarHeight(): number {
  if (typeof document === "undefined") return 0;
  const bottomBar = document.querySelector<HTMLElement>(MOBILE_BOTTOM_BAR_SELECTOR);
  if (!bottomBar) return 0;
  return Math.ceil(bottomBar.getBoundingClientRect().height || bottomBar.offsetHeight || 0);
}

export function useMobileBottomOffset(): string {
  const [mobileBottomBarHeight, setMobileBottomBarHeight] = React.useState<number | null>(null);

  React.useEffect(() => {
    let resizeObserver: ResizeObserver | undefined;
    let mutationObserver: MutationObserver | undefined;
    let observedBottomBar: HTMLElement | undefined;

    const updateBottomBarHeight = () => {
      const nextHeight = getBottomBarHeight();
      setMobileBottomBarHeight((prev) => (prev === nextHeight ? prev : nextHeight));
    };

    const observeBottomBar = () => {
      if (typeof ResizeObserver === "undefined" || typeof document === "undefined") return;
      const bottomBar = document.querySelector<HTMLElement>(MOBILE_BOTTOM_BAR_SELECTOR) ?? undefined;
      if (bottomBar === observedBottomBar) return;

      resizeObserver?.disconnect();
      observedBottomBar = bottomBar;

      if (!bottomBar) return;
      resizeObserver ??= new ResizeObserver(() => {
        updateBottomBarHeight();
      });
      resizeObserver.observe(bottomBar);
    };

    const handleViewportChange = () => {
      observeBottomBar();
      updateBottomBarHeight();
    };

    observeBottomBar();
    updateBottomBarHeight();
    if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
      mutationObserver = new MutationObserver(() => {
        handleViewportChange();
      });
      mutationObserver.observe(document.body, { childList: true, subtree: true });
    }
    globalThis.addEventListener("resize", handleViewportChange);
    globalThis.addEventListener("orientationchange", handleViewportChange);

    const rafId =
      globalThis.window !== undefined
        ? globalThis.requestAnimationFrame(handleViewportChange)
        : undefined;

    return () => {
      globalThis.removeEventListener("resize", handleViewportChange);
      globalThis.removeEventListener("orientationchange", handleViewportChange);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      if (globalThis.window !== undefined && rafId !== undefined) {
        globalThis.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  if (mobileBottomBarHeight === null) {
    return `${DEFAULT_MOBILE_BOTTOM_BAR_HEIGHT}px + env(safe-area-inset-bottom)`;
  }
  if (mobileBottomBarHeight > 0) {
    return `${mobileBottomBarHeight}px`;
  }
  return "env(safe-area-inset-bottom)";
}
