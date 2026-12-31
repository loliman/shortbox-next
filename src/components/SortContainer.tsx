"use client";

import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import React from "react";
import Box from "@mui/material/Box";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ViewStreamIcon from "@mui/icons-material/ViewStream";
import ViewModuleIcon from "@mui/icons-material/ViewModule";
import type { SelectedRoot } from "../types/domain";
import { generateSeoUrl } from "../lib/routes/hierarchy";
import {
  buildSortNavigationQuery,
  getListingDirection,
  getListingOrder,
  getListingView,
  type ListingQuery,
} from "../util/listingQuery";
import { buildRouteHref } from "./generic/routeHref";
import { usePendingNavigation } from "./generic/usePendingNavigation";

const SORT_OPTIONS = ["updatedat", "createdat", "releasedate", "readingorder"] as const;
type SortOption = (typeof SORT_OPTIONS)[number];

const SORT_OPTION_LABELS: Record<SortOption, string> = {
  updatedat: "Änderung",
  createdat: "Erfassung",
  releasedate: "Erscheinung",
  readingorder: "Reading Order",
};

type SortContainerProps = {
  query?: ListingQuery;
  selected?: SelectedRoot;
  us?: boolean;
  compactLayout?: boolean;
  showPendingIndicator?: boolean;
  pendingNavigation?: {
    isPending: boolean;
    push: (href: string) => void;
  };
};

export default function SortContainer(ownProps: Readonly<SortContainerProps>) {
  const localPendingNavigation = usePendingNavigation();
  const { isPending, push } = ownProps.pendingNavigation ?? localPendingNavigation;
  const query = ownProps.query;
  const us = Boolean(ownProps.us);
  const selected = ownProps.selected;

  const currentOrder = toValidSortOption(getListingOrder(query));
  const currentDirection = toDirection(getListingDirection(query));
  const currentView = getListingView(query, ownProps.compactLayout ? "strip" : "gallery");
  const hasArcFilter = typeof query?.filter === "string" && query.filter.includes('"arcs"');
  const visibleSortOptions = SORT_OPTIONS.filter(
    (option) => option !== "readingorder" || currentOrder === "readingorder" || hasArcFilter
  );

  const target = selected || { us };

  const sortChips = (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={currentOrder}
      disabled={isPending}
      aria-label="Sortierung"
      onChange={(_, value: SortOption | null) => {
        if (isPending) return;
        const nextOrder = value ?? currentOrder;
        const isActive = nextOrder === currentOrder;
        const defaultDir: "ASC" | "DESC" = nextOrder === "readingorder" ? "ASC" : "DESC";
        const nextDir = isActive
          ? (currentDirection === "ASC" ? "DESC" : "ASC")
          : defaultDir;

        push(
          buildRouteHref(
            generateSeoUrl(target, us),
            query,
            buildSortNavigationQuery(query, {
              order: nextOrder,
              direction: nextDir,
            })
          )
        );
      }}
      sx={{
        maxWidth: "100%",
        overflowX: "auto",
        scrollbarWidth: "none",
        "&::-webkit-scrollbar": { display: "none" },
        "& .MuiToggleButton-root": {
          px: { xs: 1.1, sm: 1.5 },
          py: { xs: 0.25, sm: 0.45 },
          height: { xs: 26, sm: 32 },
          fontSize: { xs: "0.7rem", sm: "0.78rem" },
          fontWeight: 600,
          textTransform: "none",
          whiteSpace: "nowrap",
          gap: 0.5,
        },
      }}
    >
      {visibleSortOptions.map((option) => {
        const isActive = option === currentOrder;
        const label = SORT_OPTION_LABELS[option];

        return (
          <ToggleButton key={option} value={option}>
            <span>{label}</span>
            {isActive ? (
              <Box
                component="span"
                sx={{
                  display: "inline-flex",
                  alignItems: "center",
                }}
              >
                {currentDirection === "ASC" ? (
                  <ArrowUpwardIcon sx={{ fontSize: { xs: 12, sm: 14 } }} />
                ) : (
                  <ArrowDownwardIcon sx={{ fontSize: { xs: 12, sm: 14 } }} />
                )}
              </Box>
            ) : null}
          </ToggleButton>
        );
      })}
    </ToggleButtonGroup>
  );

  const viewToggle = (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={currentView}
      disabled={isPending}
      aria-label="Darstellungsmodus"
      onChange={(e, value: "strip" | "gallery" | null) => {
        if (!value) return;
        push(
          buildRouteHref(
            generateSeoUrl(target, us),
            query,
            buildSortNavigationQuery(query, {
              view: value,
            })
          )
        );
      }}
      sx={{
        "& .MuiToggleButton-root": {
          px: { xs: 0.75, sm: 1.25 },
          py: { xs: 0.25, sm: 0.5 },
          minWidth: { xs: 28, sm: 36 },
          height: { xs: 26, sm: 32 },
          "& .MuiSvgIcon-root": {
            fontSize: { xs: "0.95rem", sm: "1.15rem" },
          },
        },
      }}
    >
      <ToggleButton value="strip" aria-label="Streifenansicht">
        <ViewStreamIcon fontSize="small" />
      </ToggleButton>
      <ToggleButton value="gallery" aria-label="Galerieansicht">
        <ViewModuleIcon fontSize="small" />
      </ToggleButton>
    </ToggleButtonGroup>
  );

  return (
    <Box
      sx={{
        display: "flex",
        flexWrap: { xs: "wrap", sm: "nowrap" },
        alignItems: "center",
        justifyContent: "space-between",
        gap: { xs: 1, sm: 1.5 },
        width: "100%",
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          flex: { xs: "1 1 auto", sm: 1 },
          minWidth: 0,
        }}
      >
        {sortChips}
      </Box>
      {viewToggle}
    </Box>
  );
}

function toValidSortOption(value: string): SortOption {
  if ((SORT_OPTIONS as readonly string[]).includes(value)) {
    return value as SortOption;
  }
  return "releasedate";
}

function toDirection(value: string): "ASC" | "DESC" {
  return value === "ASC" ? "ASC" : "DESC";
}
