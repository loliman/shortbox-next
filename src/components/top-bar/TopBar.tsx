"use client";

import Toolbar from "@mui/material/Toolbar";
import Drawer from "@mui/material/Drawer";
import Typography from "@mui/material/Typography";
import Switch from "@mui/material/Switch";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { alpha, styled } from "@mui/material/styles";
import IconButton from "@mui/material/IconButton";
import ButtonBase from "@mui/material/ButtonBase";
import type { SelectedRoot } from "../../types/domain";
import { AppMenuIcon, AppClearIcon } from "../generic/Icons";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import { isMockMode } from "../../app/mockMode";
import { mutationRequest } from "../../lib/client/mutation-request";
import type { RouteQuery } from "../../types/route-ui";
import { buildRouteHref } from "../generic/routeHref";
import { usePendingNavigation } from "../generic/usePendingNavigation";
import { useNavigationFeedbackContext, useThemeModeContext } from "../generic/AppContext";
import SearchBar from "./SearchBar";
import TopBarFilterMenu from "./TopBarFilterMenu";

type SwitchComponentProps = {
  checked: boolean;
  color?: "primary";
  inputProps?: Record<string, string>;
  slotProps?: {
    input?: Record<string, string>;
  };
  onChange: () => void;
  disabled?: boolean;
};

type DeferredDesktopActionsProps = {
  us: boolean;
  session?: { loggedIn?: boolean; canAdmin?: boolean } | null;
  query?: { filter?: string | null; order?: string | null; direction?: string | null } | null;
  localeSwitchAriaLabel: string;
  changeRequestsCount: number;
  previewImportActive: boolean;
  toggleTheme?: () => void;
  onNavigate: (href: string) => void;
  onLogout: () => void;
  resetNavigationState?: () => void;
  SwitchComponent: React.ComponentType<SwitchComponentProps>;
  navigationPending?: boolean;
};

type DeferredMobileBottomBarProps = {
  us: boolean;
  session?: { loggedIn?: boolean; canAdmin?: boolean } | null;
  query?: { filter?: string | null; order?: string | null; direction?: string | null } | null;
  isFilterActive?: boolean | string | null;
  selected: unknown;
  initialFilterCount?: number | null;
  localeSwitchAriaLabel: string;
  changeRequestsCount: number;
  previewImportActive: boolean;
  onOpenSearch: () => void;
  onToggleDrawer?: () => void;
  onNavigate: (href: string) => void;
  onLogout: () => void;
  resetNavigationState?: () => void;
  SwitchComponent: React.ComponentType<SwitchComponentProps>;
  HamburgerIconComponent: React.ComponentType<{ open: boolean }>;
  drawerOpen?: boolean;
  showNavigation?: boolean;
  navigationPending?: boolean;
  FilterButton: React.ComponentType<{
    us: boolean;
    selected: unknown;
    isFilterActive?: boolean | string | null;
    initialFilterCount?: number | null;
    query?: { filter?: string | null } | null;
    session?: { loggedIn?: boolean } | null;
  }>;
};

const DeferredDesktopActions = dynamic<DeferredDesktopActionsProps>(
  async () => (await import("./TopBarControls")).DesktopActions,
  {
    ssr: false,
    loading: () => <DesktopActionsPlaceholder />,
  }
);

const DeferredMobileBottomBar = dynamic<DeferredMobileBottomBarProps>(
  async () => (await import("./TopBarControls")).MobileBottomBar,
  {
    ssr: false,
    loading: () => null,
  }
);

const DeferredThemeToggleButton = dynamic<{ onClick?: () => void }>(
  async () => (await import("./TopBarControls")).ThemeToggleButton,
  {
    ssr: false,
    loading: () => <ThemeTogglePlaceholder />,
  }
);

interface TopBarProps {
  toggleDrawer?: () => void;
  drawerOpen?: boolean;
  us: boolean;
  showNavigation?: boolean;
  compactLayout?: boolean;
  hideSearchBar?: boolean;
  session?: { loggedIn?: boolean; canAdmin?: boolean } | null;
  query?: RouteQuery | null;
  selected: SelectedRoot;
  resetNavigationState?: () => void;
  toggleTheme?: () => void;
  enqueueSnackbar?: (
    message: string,
    options?: { variant?: "success" | "error" | "warning" | "info" }
  ) => void;
  initialFilterCount?: number | null;
  changeRequestsCount?: number;
  previewImportActive?: boolean;
}

const SEARCH_MAX_WIDTH = 520;
const Android12Switch = styled(Switch)(({ theme }) => ({
  padding: 8,
  width: 62,
  height: 34,
  "& .MuiSwitch-track": {
    borderRadius: 22 / 2,
    opacity: 1,
    backgroundColor: alpha(theme.palette.text.primary, 0.14),
    border: `1px solid ${alpha(theme.palette.text.primary, 0.18)}`,
    ...theme.applyStyles("dark", {
      backgroundColor: alpha(theme.palette.text.secondary, 0.26),
      border: `1px solid ${alpha(theme.palette.text.secondary, 0.45)}`,
    }),
    "&::before, &::after": {
      content: '""',
      position: "absolute",
      top: "50%",
      transform: "translateY(-50%)",
      width: 16,
      height: 16,
    },
    "&::before": {
      backgroundImage: `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" height="16" width="16" viewBox="0 0 24 24"><path fill="${encodeURIComponent(
        theme.palette.getContrastText(theme.palette.primary.main)
      )}" d="M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z"/></svg>')`,
      left: 12,
    },
    "&::after": {
      backgroundImage: `url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" height="16" width="16" viewBox="0 0 24 24"><path fill="${encodeURIComponent(
        theme.palette.getContrastText(theme.palette.primary.main)
      )}" d="M19,13H5V11H19V13Z" /></svg>')`,
      right: 12,
    },
  },
  "& .MuiSwitch-switchBase": {
    margin: 0,
    padding: 7,
    transitionDuration: "220ms",
    "&.Mui-checked": {
      transform: "translateX(28px)",
      color: theme.palette.common.white,
      "& + .MuiSwitch-track": {
        backgroundColor: theme.palette.success.main,
        borderColor: theme.palette.success.main,
        opacity: 1,
      },
    },
  },
  "& .MuiSwitch-thumb": {
    boxShadow: "0 1px 4px rgba(0,0,0,0.35)",
    backgroundColor: theme.vars?.palette.background.paper ?? theme.palette.background.paper,
    border: `1px solid ${alpha(theme.palette.text.primary, 0.14)}`,
    ...theme.applyStyles("dark", {
      backgroundColor: theme.palette.common.white,
      border: `1px solid ${alpha(theme.palette.common.black, 0.24)}`,
    }),
    width: 20,
    height: 20,
    margin: 0,
  },
}));

export default function TopBar(ownProps: Readonly<TopBarProps>) {
  const navigationFeedback = useNavigationFeedbackContext();
  const {
    navigationPending,
    push: pushNavigation,
    refresh: refreshNavigation,
  } = usePendingNavigation();
  const progressVisible = navigationFeedback.navigationPending || navigationFeedback.chromeLoading;
  const toggleDrawer = ownProps.toggleDrawer;
  const drawerOpen = ownProps.drawerOpen;
  const us = Boolean(ownProps.us);
  const selected = ownProps.selected ?? { us };
  const query = ownProps.query as
    | { filter?: string | null; order?: string | null; direction?: string | null }
    | null
    | undefined;
  const showNavigation = ownProps.showNavigation ?? true;
  const compactLayout = Boolean(ownProps.compactLayout);
  const hideSearchBar = Boolean(ownProps.hideSearchBar);
  const [mobileSearchOpen, setMobileSearchOpen] = React.useState(false);
  let isFilter: string | null = null;
  if (typeof query?.filter === "string") {
    isFilter = query.filter;
  } else if (query?.filter) {
    isFilter = String(query.filter);
  }
  const localeSwitchAriaLabel = us ? "Zu Deutsch wechseln" : "Zu US wechseln";
  const changeRequestsCount = ownProps.changeRequestsCount ?? 0;
  const previewImportActive = Boolean(ownProps.previewImportActive);

  const onLogout = async () => {
    if (isMockMode) {
      ownProps.enqueueSnackbar?.("Auf Wiedersehen!", { variant: "success" });
      refreshNavigation();
      return;
    }

    try {
      const result = await mutationRequest<{ success?: boolean }>({
        url: "/api/auth/logout",
        method: "POST",
      });

      if (!result.success) {
        ownProps.enqueueSnackbar?.("Logout fehlgeschlagen", { variant: "error" });
        return;
      }

      ownProps.enqueueSnackbar?.("Auf Wiedersehen!", { variant: "success" });
      refreshNavigation();
    } catch (error) {
      const message = error instanceof Error && error.message ? ` [${error.message}]` : "";
      ownProps.enqueueSnackbar?.("Logout fehlgeschlagen" + message, { variant: "error" });
    }
  };

  const navigate = React.useCallback((href: string) => pushNavigation(href), [pushNavigation]);

  const focusQuickSearchInput = React.useCallback(() => {
    let attempts = 0;
    const maxAttempts = 6;

    const tryFocus = () => {
      const inputs = Array.from(
        document.querySelectorAll<HTMLInputElement>('input[data-shortbox-search-input="true"]')
      );
      const activeInput = inputs.find(
        (input) =>
          input.offsetParent !== null &&
          !input.disabled &&
          input.tabIndex !== -1 &&
          !input.closest('[aria-hidden="true"]')
      );

      if (activeInput) {
        activeInput.focus();
        activeInput.select();
        return;
      }

      attempts += 1;
      if (attempts > maxAttempts) return;
      globalThis.setTimeout(tryFocus, 48);
    };

    tryFocus();
  }, []);

  React.useEffect(() => {
    const isEditableTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      if (target.isContentEditable) return true;
      return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
    };

    const handleShortcut = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k") return;
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      if (isEditableTarget(event.target)) return;

      if (compactLayout && !hideSearchBar) {
        event.preventDefault();
        setMobileSearchOpen(true);
        globalThis.requestAnimationFrame(() => {
          focusQuickSearchInput();
        });
      }
    };

    globalThis.addEventListener("keydown", handleShortcut);
    return () => globalThis.removeEventListener("keydown", handleShortcut);
  }, [compactLayout, focusQuickSearchInput, hideSearchBar]);

  return (
    <>
      <AppBar
        position="sticky"
        sx={{
          zIndex: (theme) => theme.zIndex.drawer + 10,
          position: "sticky",
          overflow: "visible",
          borderBottomWidth: 1,
          borderBottomStyle: "solid",
          borderBottomColor: "divider",
          backgroundColor: "var(--shortbox-header-bg-color) !important",
          backgroundImage: "none !important",
          color: "text.primary",
        }}
      >
        <Box
          sx={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: -2,
            pointerEvents: "none",
            backdropFilter: "blur(12px) !important",
          }}
        />
        <Toolbar
          sx={{
            display: compactLayout ? "flex" : "grid",
            alignItems: "center",
            justifyContent: compactLayout ? "space-between" : undefined,
            width: "100%",
            columnGap: 1,
            gridTemplateColumns: {
              xs: "auto minmax(148px, 1fr) auto",
              sm: "minmax(0, 1fr) auto minmax(0, 1fr)",
            },
          }}
        >
          <TopBarStart
            compactLayout={compactLayout}
            showNavigation={showNavigation}
            drawerOpen={drawerOpen}
            toggleDrawer={toggleDrawer}
            hideLogo={hideSearchBar}
            us={us}
            query={query}
            resetNavigationState={ownProps.resetNavigationState}
            onNavigate={navigate}
          />

          <TopBarCompactActions
            compactLayout={compactLayout}
            toggleTheme={ownProps.toggleTheme}
            session={ownProps.session}
          />

          <Box
            aria-hidden={hideSearchBar}
            sx={{
              display: compactLayout ? "none" : { xs: "none", sm: "flex" },
              justifySelf: "center",
              width: "100%",
              justifyContent: "center",
              opacity: hideSearchBar ? 0 : 1,
              visibility: hideSearchBar ? "hidden" : "visible",
              pointerEvents: hideSearchBar ? "none" : "auto",
              transform: hideSearchBar ? "translateY(14px) scale(0.96)" : "none",
              transition:
                "opacity 240ms cubic-bezier(0.22, 1, 0.36, 1), transform 280ms cubic-bezier(0.22, 1, 0.36, 1), visibility 240ms",
            }}
          >
            <TopBarSearchCenter
              compactLayout={compactLayout}
              us={us}
              selected={selected}
              isFilterActive={isFilter}
              initialFilterCount={ownProps.initialFilterCount}
              query={query}
              session={ownProps.session}
            />
          </Box>

          {compactLayout ? null : (
            <DeferredDesktopActions
              us={us}
              session={ownProps.session}
              query={query}
              localeSwitchAriaLabel={localeSwitchAriaLabel}
              changeRequestsCount={changeRequestsCount}
              previewImportActive={previewImportActive}
              toggleTheme={ownProps.toggleTheme}
              onNavigate={navigate}
              navigationPending={navigationPending}
              onLogout={onLogout}
              resetNavigationState={ownProps.resetNavigationState}
              SwitchComponent={Android12Switch}
            />
          )}
        </Toolbar>

        {progressVisible ? <GlobalNavigationIndicator /> : null}
      </AppBar>

      {compactLayout && !hideSearchBar ? (
        <MobileSearchSheet
          open={mobileSearchOpen}
          us={us}
          query={query}
          isFilterActive={isFilter}
          session={ownProps.session}
          initialFilterCount={ownProps.initialFilterCount}
          onClose={() => setMobileSearchOpen(false)}
        />
      ) : null}

      {compactLayout ? (
        <DeferredMobileBottomBar
          us={us}
          session={ownProps.session}
          query={query}
          selected={selected}
          isFilterActive={isFilter}
          initialFilterCount={ownProps.initialFilterCount}
          localeSwitchAriaLabel={localeSwitchAriaLabel}
          changeRequestsCount={changeRequestsCount}
          previewImportActive={previewImportActive}
          onOpenSearch={() => {
            if (hideSearchBar) {
              focusQuickSearchInput();
              return;
            }
            setMobileSearchOpen(true);
          }}
          onToggleDrawer={showNavigation ? () => toggleDrawer?.() : undefined}
          onNavigate={navigate}
          navigationPending={navigationPending}
          onLogout={onLogout}
          resetNavigationState={ownProps.resetNavigationState}
          SwitchComponent={Android12Switch}
          HamburgerIconComponent={HamburgerIcon}
          drawerOpen={drawerOpen}
          showNavigation={showNavigation}
          FilterButton={TopBarFilterMenu}
        />
      ) : null}
    </>
  );
}

function TopBarStart(props: Readonly<{
  compactLayout: boolean;
  showNavigation: boolean;
  drawerOpen?: boolean;
  toggleDrawer?: () => void;
  hideLogo?: boolean;
  us: boolean;
  query?: RouteQuery | null;
  resetNavigationState?: () => void;
  onNavigate: (href: string) => void;
}>) {
  const homeHref = buildRouteHref(props.us ? "/us" : "/de", props.query);

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        minWidth: 0,
        flexShrink: 0,
      }}
    >
      {!props.showNavigation || props.compactLayout ? null : (
        <IconButton
          color="inherit"
          aria-label="Navigation umschalten"
          onClick={() => props.toggleDrawer?.()}
          sx={{ mr: 0.5 }}
        >
          <HamburgerIcon open={Boolean(props.drawerOpen)} />
        </IconButton>
      )}

      <ButtonBase
        component={Link}
        href={homeHref}
        aria-label="Zur Startseite"
        aria-hidden={Boolean(props.hideLogo)}
        tabIndex={props.hideLogo ? -1 : undefined}
        onClick={(event) => {
          props.resetNavigationState?.();
          if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          ) {
            return;
          }
          event.preventDefault();
          props.onNavigate(homeHref);
        }}
        sx={{
          display: "inline-flex",
          lineHeight: 0,
          borderRadius: 1,
          px: 0.25,
          opacity: props.hideLogo ? 0 : 1,
          visibility: props.hideLogo ? "hidden" : "visible",
          pointerEvents: props.hideLogo ? "none" : "auto",
          transform: props.hideLogo ? "translateX(-8px) scale(0.94)" : "translateX(0) scale(1)",
          transition:
            "opacity 240ms cubic-bezier(0.22, 1, 0.36, 1), transform 260ms cubic-bezier(0.22, 1, 0.36, 1), visibility 240ms",
        }}
      >
        <Box component="img" src="/Shortbox_Logo.png" alt="Shortbox" sx={{ height: 34 }} />
      </ButtonBase>
    </Box>
  );
}

function TopBarCompactActions(props: Readonly<{
  compactLayout: boolean;
  toggleTheme?: () => void;
  session?: { canAdmin?: boolean } | null;
}>) {
  if (!props.compactLayout) return null;

  return (
    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.25 }}>
      <DeferredThemeToggleButton onClick={props.toggleTheme} />
    </Box>
  );
}

function TopBarSearchCenter(props: Readonly<{
  compactLayout: boolean;
  us: boolean;
  selected: SelectedRoot;
  isFilterActive?: string | null;
  initialFilterCount?: number | null;
  query?: { filter?: string | null; order?: string | null; direction?: string | null } | null;
  session?: { loggedIn?: boolean } | null;
}>) {
  const { push } = usePendingNavigation();
  const handleFilterChange = (nextFilter: string | null) => {
    push(
      buildRouteHref(window.location.pathname, props.query, {
        filter: nextFilter,
        from: null,
        tab: null,
      })
    );
  };

  return (
    <Box
      sx={{
        minWidth: 0,
        width: { sm: "360px", md: SEARCH_MAX_WIDTH },
        maxWidth: "100%",
        justifySelf: "center",
        px: 1,
        display: props.compactLayout ? "none" : { xs: "none", sm: "flex" },
        alignItems: "center",
        gap: 0.5,
      }}
    >
      <Box sx={{ minWidth: 0, flex: 1, position: "relative" }}>
        <SearchBar
          us={props.us}
          compactLayout={false}
          filterQuery={props.isFilterActive}
          onFilterChange={handleFilterChange}
          hasSession={Boolean(props.session?.loggedIn)}
          initialFilterCount={props.initialFilterCount}
        />
      </Box>
    </Box>
  );
}

function MobileSearchSheet(props: Readonly<{
  open: boolean;
  us: boolean;
  query?: { filter?: string | null; order?: string | null; direction?: string | null } | null;
  isFilterActive?: string | null;
  session?: { loggedIn?: boolean } | null;
  initialFilterCount?: number | null;
  onClose: () => void;
}>) {
  const themeContext = useThemeModeContext();
  const flavor = themeContext?.designFlavor ?? "mac";
  const { push } = usePendingNavigation();
  const handleFilterChange = (nextFilter: string | null) => {
    props.onClose();
    push(
      buildRouteHref(window.location.pathname, props.query, {
        filter: nextFilter,
        from: null,
        tab: null,
      })
    );
  };

  return (
    <Drawer
      anchor="bottom"
      open={props.open}
      onClose={props.onClose}
      ModalProps={{ keepMounted: false }}
      slotProps={{
        paper: {
          sx: {
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            height: "78dvh",
            maxHeight: "78dvh",
            backgroundColor: "var(--shortbox-glass-bg-drawer) !important",
            backdropFilter: "var(--shortbox-glass-blur)",
            borderTop: "1px solid",
            borderTopColor: "rgba(0, 0, 0, 0.08)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            '[data-theme="dark"] &': {
              borderTopColor: "rgba(255, 255, 255, 0.1)",
            },
          },
        },
      }}
    >
      <Box
        sx={{
          width: 36,
          height: 5,
          borderRadius: 2.5,
          backgroundColor: (theme) =>
            theme.palette.mode === "dark" ? "rgba(255, 255, 255, 0.2)" : "rgba(0, 0, 0, 0.2)",
          mx: "auto",
          mt: 1.25,
          mb: 0.75,
          flexShrink: 0,
        }}
      />
      <Box
        sx={{
          px: 2,
          pb: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          flexShrink: 0,
        }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: 700, fontSize: "1rem" }}>
          Suche
        </Typography>
        <IconButton
          aria-label="Suche schließen"
          onClick={props.onClose}
          sx={{
            width: 40,
            height: 40,
            color: "text.secondary",
          }}
        >
          <AppClearIcon flavor={flavor} />
        </IconButton>
      </Box>
      <Box
        sx={{
          px: 2,
          pb: "calc(1rem + env(safe-area-inset-bottom))",
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
        }}
      >
        <SearchBar
          us={props.us}
          autoFocus={true}
          compactLayout={true}
          inlinePopper={true}
          filterQuery={props.isFilterActive}
          onFilterChange={handleFilterChange}
          hasSession={Boolean(props.session?.loggedIn)}
          initialFilterCount={props.initialFilterCount}
        />
      </Box>
    </Drawer>
  );
}

function DesktopActionsPlaceholder() {
  return (
    <Box
      aria-hidden
      sx={{
        display: { xs: "none", sm: "flex" },
        alignItems: "center",
        gap: 0.75,
        minWidth: 0,
        justifySelf: "end",
      }}
    >
      <Box
        sx={{
          width: 78,
          height: 28,
          borderRadius: "8px",
          bgcolor: "rgba(255,255,255,0.12)",
          border: "1px solid rgba(255,255,255,0.16)",
        }}
      />
      <ThemeTogglePlaceholder />
    </Box>
  );
}

function ThemeTogglePlaceholder() {
  return <Box aria-hidden sx={{ width: 40, height: 40, borderRadius: "50%" }} />;
}

function GlobalNavigationIndicator() {
  return (
    <Box
      aria-hidden
      sx={(theme) => ({
        position: "absolute",
        left: 0,
        right: 0,
        bottom: -1,
        height: 3,
        overflow: "hidden",
        pointerEvents: "none",
        backgroundColor: "rgba(225, 29, 72, 0.14)",
        ...theme.applyStyles("dark", {
          backgroundColor: "rgba(251, 113, 133, 0.18)",
        }),
        "&::after": {
          content: '""',
          position: "absolute",
          top: 0,
          bottom: 0,
          width: "36%",
          minWidth: 144,
          borderRadius: 999,
          background:
            "linear-gradient(90deg, rgba(225,29,72,0), rgba(225,29,72,0.95), rgba(225,29,72,0))",
          boxShadow: "0 0 12px rgba(225,29,72,0.45)",
          animation: "shortboxNavigationIndicator 820ms linear infinite",
          ...theme.applyStyles("dark", {
            background:
              "linear-gradient(90deg, rgba(251,113,133,0), rgba(251,113,133,0.95), rgba(251,113,133,0))",
            boxShadow: "0 0 12px rgba(251,113,133,0.45)",
          }),
        },
        "@keyframes shortboxNavigationIndicator": {
          "0%": { transform: "translateX(-125%)" },
          "100%": { transform: "translateX(410%)" },
        },
      })}
    />
  );
}

function HamburgerIcon(props: Readonly<{ open: boolean }>) {
  const themeContext = useThemeModeContext();
  const flavor = themeContext?.designFlavor ?? "mac";
  return props.open ? <ChevronLeftIcon /> : <AppMenuIcon flavor={flavor} />;
}
