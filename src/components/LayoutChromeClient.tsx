"use client";

import React from "react";
import dynamic from "next/dynamic";
import Box from "@mui/material/Box";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import type { IssueNode, PublisherNode, SeriesNode } from "./nav-bar/listTreeUtils";
import type { SessionData } from "../types/session";
import { useInitialResponsiveGuess } from "../app/responsiveGuessContext";
import type { LayoutRouteData, RouteQuery } from "../types/route-ui";
import TopBar from "./top-bar/TopBar";
import NavDrawer from "./nav-bar/NavDrawer";
import NavLoadingPlaceholder from "./nav-bar/NavLoadingPlaceholder";
import { useThemeModeContext } from "./generic/AppContext";
import { useSnackbarBridge } from "./generic/useSnackbarBridge";
import { useLayoutChromeState } from "./useLayoutChromeState";

const DeferredNavList = dynamic(() => import("./nav-bar/List"), {
  ssr: false,
  loading: () => null,
});

interface LayoutChromeClientProps {
  selected: LayoutRouteData["selected"];
  us: boolean;
  showNavigation?: boolean;
  hideSearchBar?: boolean;
  query?: RouteQuery | null;
  initialPublisherNodes?: PublisherNode[];
  initialSeriesNodesByPublisher?: Record<string, SeriesNode[]>;
  initialIssueNodesBySeriesKey?: Record<string, IssueNode[]>;
  drawerOpen?: boolean;
  session?: SessionData | null;
  initialFilterCount?: number | null;
  changeRequestsCount?: number;
  previewImportActive?: boolean;
  navigationLoading?: boolean;
}

export default function LayoutChromeClient(props: Readonly<LayoutChromeClientProps>) {
  const showNavigation = props.showNavigation ?? true;
  const navigationInstanceKey = [
    props.us,
    readRouteQueryValue(props.query?.filter),
    readRouteQueryValue(props.query?.routeFilterKind),
    readRouteQueryValue(props.query?.routeFilterSlug),
    getSelectedPathKey(props.selected),
  ].join("|");
  const theme = useTheme();
  const initialGuess = useInitialResponsiveGuess();
  const isLandscape = useMediaQuery("(orientation: landscape)", {
    defaultMatches: initialGuess?.isLandscape ?? true,
  });
  const isPhone = useMediaQuery(theme.breakpoints.down("sm"), {
    defaultMatches: initialGuess?.isPhone ?? false,
  });
  const isDesktop = useMediaQuery(theme.breakpoints.up("lg"), {
    defaultMatches: initialGuess?.isDesktop ?? true,
  });
  const isTablet = !isPhone && !isDesktop;
  const isTabletLandscape = isTablet && isLandscape;
  const isPhonePortrait = isPhone && !isLandscape;
  const isCompact = isPhone || (isTablet && !isLandscape);
  const navWide = isDesktop || isTabletLandscape;
  const session = props.session ?? null;
  const temporaryDrawer = isCompact;
  const themeContext = useThemeModeContext();
  const snackbarBridge = useSnackbarBridge();
  const chromeState = useLayoutChromeState(
    showNavigation
      ? {
          drawerOpen: props.drawerOpen,
          navWide,
          temporaryDrawer,
        }
      : null
  );
  const navPayloadReady = !props.navigationLoading && Boolean(props.initialPublisherNodes);
  let navigationContent: React.ReactNode = null;

  if (showNavigation) {
    navigationContent = navPayloadReady ? (
      <DeferredNavList
        key={navigationInstanceKey}
        initialPublisherNodes={props.initialPublisherNodes}
        initialSeriesNodesByPublisher={props.initialSeriesNodesByPublisher}
        initialIssueNodesBySeriesKey={props.initialIssueNodesBySeriesKey}
        drawerOpen={chromeState.drawerOpen}
        toggleDrawer={chromeState.toggleDrawer}
        temporaryDrawer={temporaryDrawer}
        phonePortrait={isPhonePortrait}
        query={
          props.query as
            | {
                filter?: string | null;
                routeFilterKind?: string | null;
                routeFilterSlug?: string | null;
                navOpen?: string | null;
                navPublisher?: string | null;
                navSeries?: string | null;
              }
            | null
        }
        selected={props.selected}
        session={session}
        us={props.us}
        loading={props.navigationLoading}
      />
    ) : chromeState.drawerOpen ? (
      <NavListLoadingFallback />
    ) : null;
  }

  const effectiveHideSearchBar = Boolean(props.hideSearchBar) && !chromeState.drawerOpen;

  return (
    <>
      <TopBar
        toggleDrawer={chromeState.toggleDrawer}
        drawerOpen={chromeState.drawerOpen}
        us={props.us}
        showNavigation={showNavigation}
        compactLayout={isCompact}
        hideSearchBar={effectiveHideSearchBar}
        session={session}
        query={props.query}
        selected={props.selected}
        resetNavigationState={chromeState.resetNavigationState}
        toggleTheme={themeContext.toggleTheme}
        enqueueSnackbar={snackbarBridge.enqueueSnackbar}
        initialFilterCount={props.initialFilterCount}
        changeRequestsCount={props.changeRequestsCount ?? 0}
        previewImportActive={props.previewImportActive ?? false}
      />

      {navigationContent}
    </>
  );
}

function readRouteQueryValue(value: unknown): string {
  if (typeof value === "string") return value;
  return "";
}

function getSelectedPathKey(selected: LayoutRouteData["selected"]) {
  if (selected.issue) {
    return [
      "issue",
      readPathValue(selected.issue.series.publisher.name),
      readPathValue(selected.issue.series.title),
      readPathValue(selected.issue.series.volume),
      readPathValue(selected.issue.series.startyear),
      readPathValue(selected.issue.number),
      readPathValue(selected.issue.format),
      readPathValue(selected.issue.variant),
    ].join("|");
  }

  if (selected.series) {
    return [
      "series",
      readPathValue(selected.series.publisher.name),
      readPathValue(selected.series.title),
      readPathValue(selected.series.volume),
      readPathValue(selected.series.startyear),
    ].join("|");
  }

  if (selected.publisher) {
    return ["publisher", readPathValue(selected.publisher.name)].join("|");
  }

  return "root";
}

function readPathValue(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  return "";
}

function NavListLoadingFallback() {
  const theme = useTheme();
  const initialGuess = useInitialResponsiveGuess();
  const isLandscape = useMediaQuery("(orientation: landscape)", {
    defaultMatches: initialGuess?.isLandscape ?? true,
  });
  const isPhone = useMediaQuery(theme.breakpoints.down("sm"), {
    defaultMatches: initialGuess?.isPhone ?? false,
  });
  const isDesktop = useMediaQuery(theme.breakpoints.up("lg"), {
    defaultMatches: initialGuess?.isDesktop ?? true,
  });
  const isTablet = !isPhone && !isDesktop;
  const temporaryDrawer = isPhone || (isTablet && !isLandscape);
  const listRef = React.useRef<HTMLUListElement | null>(null);
  const navScrollContainerRef = React.useRef<HTMLDivElement | null>(null);

  if (temporaryDrawer) return null;

  return (
    <Box sx={{ display: { xs: "none", lg: "block" } }}>
      <NavDrawer
        temporary={temporaryDrawer}
        drawerOpen={!temporaryDrawer}
        navStateKey="nav-loading"
        navScrollContainerRef={navScrollContainerRef}
        listRef={listRef}
        disableScrollToSelected={true}
      >
        <NavLoadingPlaceholder compact />
      </NavDrawer>
    </Box>
  );
}
