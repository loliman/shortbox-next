"use client";

import React from "react";
import Box from "@mui/material/Box";

interface HomeContentSwitcherProps {
  hasForcedFeed: boolean;
  searchView: React.ReactNode;
  feedView: React.ReactNode;
}

export default function HomeContentSwitcher(props: Readonly<HomeContentSwitcherProps>) {
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  React.useEffect(() => {
    const syncFromDom = () => {
      setDrawerOpen(document.documentElement.dataset.shortboxDrawerOpen === "true");
    };
    syncFromDom();

    const handleDrawerState = (event: Event) => {
      const detail = (event as CustomEvent<{ open?: boolean }>).detail;
      if (typeof detail?.open === "boolean") {
        setDrawerOpen(detail.open);
      } else {
        syncFromDom();
      }
    };

    window.addEventListener("shortbox:drawer-state", handleDrawerState);
    return () => window.removeEventListener("shortbox:drawer-state", handleDrawerState);
  }, []);

  const showFeed = props.hasForcedFeed || drawerOpen;

  return (
    <Box sx={{ position: "relative", flex: 1, display: "flex", flexDirection: "column" }}>
      <Box
        aria-hidden={showFeed}
        sx={{
          flex: showFeed ? "0 0 0px" : 1,
          display: "flex",
          flexDirection: "column",
          opacity: showFeed ? 0 : 1,
          visibility: showFeed ? "hidden" : "visible",
          height: showFeed ? 0 : "auto",
          overflow: showFeed ? "hidden" : "visible",
          pointerEvents: showFeed ? "none" : "auto",
          transform: showFeed ? "translateY(-48px) scale(0.96)" : "translateY(0) scale(1)",
          transformOrigin: "top center",
          transition:
            "opacity 240ms cubic-bezier(0.22, 1, 0.36, 1), transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        {props.searchView}
      </Box>

      <Box
        aria-hidden={!showFeed}
        sx={{
          opacity: showFeed ? 1 : 0,
          visibility: showFeed ? "visible" : "hidden",
          height: showFeed ? "auto" : 0,
          overflow: showFeed ? "visible" : "hidden",
          pointerEvents: showFeed ? "auto" : "none",
          transform: showFeed ? "translateY(0)" : "translateY(12px)",
          transition:
            "opacity 240ms cubic-bezier(0.22, 1, 0.36, 1), transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        {props.feedView}
      </Box>
    </Box>
  );
}
