"use client";

import React from "react";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { alpha, type Theme } from "@mui/material/styles";
import { AppSearchIcon } from "../../generic/Icons";
import type { DesignFlavor } from "../../generic/AppContext";
import type { RenderChipToken } from "../../../lib/filter-query-syntax";
import FilterQueryChips from "../FilterQueryChips";
import {
  getNodeType,
  getNodeTypeBadgeSx,
  resolveSearchTransform,
  type SearchNode,
} from "./commandGroups";

interface NormalSearchAutocompleteProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  focused: boolean;
  compactLayout: boolean;
  autoFocus: boolean;
  shortcutHint: string;
  flavor: DesignFlavor;
  pattern: string;
  shortQuery: boolean;
  resolvedOptions: SearchNode[];
  resolvedLoading: boolean;
  resolvedError: unknown;
  navigationPending: boolean;
  isFilterActive: boolean;
  filterTokens: RenderChipToken[];
  onPatternChange: (value: string) => void;
  onActivateExpertMode: () => void;
  onSelectNode: (node: SearchNode) => void;
  onCloseNormalSearch: () => void;
  onNormalFocus: (event: React.FocusEvent<HTMLElement>, isFocused: boolean) => void;
  onRemoveToken: (idx: number) => void;
  onResetAll: () => void;
}

const getResultsSurfaceColor = (theme: Theme) =>
  theme.vars?.palette.background.paper ?? theme.palette.background.paper;

export default function NormalSearchAutocomplete(
  props: Readonly<NormalSearchAutocompleteProps>
) {
  const {
    inputRef,
    focused,
    compactLayout,
    autoFocus,
    shortcutHint,
    flavor,
    pattern,
    shortQuery,
    resolvedOptions,
    resolvedLoading,
    resolvedError,
    navigationPending,
    isFilterActive,
    filterTokens,
    onPatternChange,
    onActivateExpertMode,
    onSelectNode,
    onCloseNormalSearch,
    onNormalFocus,
    onRemoveToken,
    onResetAll,
  } = props;

  return (
    <Autocomplete
      size="small"
      disablePortal
      forcePopupIcon={false}
      open={focused && (resolvedOptions.length > 0 || !shortQuery || pattern.trim().length > 0)}
      slotProps={{
        popper: {
          sx: {
            position: "fixed !important",
            top: { xs: "86px !important", sm: "94px !important" },
            left: "50% !important",
            right: "auto !important",
            transform: "translateX(-50%) !important",
            width: compactLayout ? "95vw !important" : "min(96vw, 770px) !important",
            maxWidth: compactLayout ? "95vw !important" : "96vw !important",
            minWidth: compactLayout ? "95vw !important" : "min(96vw, 770px) !important",
            zIndex: (theme) => theme.zIndex.appBar + 3,
          },
        },
        paper: {
          sx: {
            borderRadius: 2,
            border: "2px solid",
            borderColor: (theme) =>
              alpha(theme.palette.text.primary, theme.palette.mode === "dark" ? 0.3 : 0.22),
            boxShadow: (theme) =>
              `0 18px 44px ${alpha(theme.palette.common.black, 0.42)}`,
            backdropFilter: "blur(10px)",
            backgroundColor: getResultsSurfaceColor,
            backgroundImage: "none",
            width: "100%",
            height: "auto",
            minHeight: "auto",
            maxHeight: "none",
            transform: focused ? "scale(1.02)" : "scale(1)",
            transformOrigin: "top center",
            transition: "transform 220ms ease",
            overflow: "hidden",
            "& .MuiAutocomplete-listbox": {
              maxHeight: "min(70dvh, 520px)",
              p: 0,
            },
            "& .MuiAutocomplete-noOptions": {
              height: 120,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              width: "100%",
              fontSize: "1rem",
              fontWeight: 600,
              p: 2,
            },
            "& .MuiAutocomplete-loading": {
              height: 120,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "100%",
              p: 2,
            },
          },
        },
      }}
      options={resolvedOptions}
      filterOptions={(options) => options}
      loading={resolvedLoading}
      inputValue={pattern}
      noOptionsText={
        shortQuery ? (
          <Typography
            component="span"
            noWrap
            sx={{ fontSize: "1rem", color: "text.primary", minWidth: 0 }}
          >
            Tippe, um zu suchen… oder v:Verlag, f:Format, erstdruck
          </Typography>
        ) : (
          <Typography
            component="span"
            noWrap
            sx={{ fontSize: "1rem", color: "text.primary", minWidth: 0 }}
          >
            {resolvedError
              ? "Suche aktuell nicht verfügbar"
              : pattern.trim()
                ? `Keine Ergebnisse für „${pattern.trim()}“ gefunden`
                : "Keine Ergebnisse gefunden"}
          </Typography>
        )
      }
      getOptionLabel={(option) =>
        typeof option === "string"
          ? option
          : `${getNodeType(option.type)} ${option.label || ""}`
      }
      isOptionEqualToValue={(option, val) => (option.url || "") === (val.url || "")}
      onInputChange={(_, value, reason) => {
        if (reason !== "input" && reason !== "clear") return;
        if (value.startsWith("/")) {
          onActivateExpertMode();
          return;
        }
        onPatternChange(value);
      }}
      onChange={(_, value) => {
        if (!value || typeof value === "string" || !value.url) return;
        onSelectNode(value);
      }}
      onClose={(_, reason) => {
        if (reason === "escape") onCloseNormalSearch();
      }}
      onFocus={(e) => onNormalFocus(e, true)}
      onBlur={(e) => onNormalFocus(e, false)}
      renderOption={(optionProps, option) => {
        const { key, ...rest } = optionProps;
        return (
          <li key={key} {...rest}>
            <Box
              sx={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                gap: 1.25,
                minWidth: 0,
              }}
            >
              <Typography component="span" noWrap sx={{ flex: 1 }}>
                {option.label || ""}
              </Typography>
              <Typography
                component="span"
                variant="caption"
                sx={{
                  px: 0.75,
                  py: 0.2,
                  borderRadius: 1,
                  fontWeight: 700,
                  flexShrink: 0,
                  ...getNodeTypeBadgeSx(option.type),
                }}
              >
                {getNodeType(option.type)}
              </Typography>
            </Box>
          </li>
        );
      }}
      sx={(theme) => ({
        width: "100%",
        transform: resolveSearchTransform(focused, compactLayout),
        transformOrigin: "top center",
        transition: "transform 220ms ease",
        "& .MuiOutlinedInput-root": {
          backgroundColor: "var(--shortbox-search-bg) !important",
          borderRadius: 2.5,
          transition: "box-shadow 180ms ease, border-color 180ms ease",
          "& input": {
            color: "var(--shortbox-search-color) !important",
            WebkitTextFillColor: "var(--shortbox-search-color) !important",
            fontWeight: 500,
            opacity: "1 !important",
          },
          "& input::placeholder": {
            color: "var(--shortbox-search-placeholder) !important",
            WebkitTextFillColor: "var(--shortbox-search-placeholder) !important",
            opacity: "1 !important",
          },
          "& fieldset": {
            borderWidth: "1.5px !important",
            borderColor: isFilterActive
              ? alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.75 : 0.6)
              : theme.palette.mode === "dark"
                ? "rgba(255, 255, 255, 0.35) !important"
                : "rgba(0, 0, 0, 0.30) !important",
          },
          "&:hover fieldset": {
            borderWidth: "1.5px !important",
            borderColor: isFilterActive
              ? alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.85 : 0.7)
              : theme.palette.mode === "dark"
                ? "rgba(255, 255, 255, 0.55) !important"
                : "rgba(0, 0, 0, 0.45) !important",
          },
          "&.Mui-focused fieldset": {
            borderWidth: "2px !important",
            borderColor:
              theme.palette.mode === "dark"
                ? theme.palette.primary.light
                : "#000000 !important",
          },
          "&.Mui-focused": {
            boxShadow: `0 0 0 3px ${alpha(theme.palette.primary.main, 0.2)}, 0 10px 26px ${alpha(
              theme.palette.common.black,
              0.35
            )}`,
            backgroundColor: "var(--shortbox-search-bg)",
          },
          ...theme.applyStyles("dark", {
            "& fieldset": {
              borderWidth: "1.5px !important",
              borderColor: isFilterActive
                ? alpha(theme.palette.primary.main, 0.75)
                : "rgba(255, 255, 255, 0.35) !important",
            },
            "&:hover fieldset": {
              borderWidth: "1.5px !important",
              borderColor: isFilterActive
                ? alpha(theme.palette.primary.main, 0.85)
                : "rgba(255, 255, 255, 0.55) !important",
            },
            "&.Mui-focused fieldset": {
              borderWidth: "2px !important",
              borderColor: `${theme.palette.primary.light} !important`,
            },
            "&.Mui-focused": {
              backgroundColor: "var(--mui-palette-background-paper)",
              boxShadow: `0 0 0 3px ${alpha(theme.palette.primary.main, 0.28)}, 0 10px 26px ${alpha(
                theme.palette.common.black,
                0.35
              )}`,
            },
          }),
        },
        "& .MuiAutocomplete-paper": {
          backgroundColor: getResultsSurfaceColor,
          backgroundImage: "none",
        },
        "& .MuiAutocomplete-listbox": {
          backgroundColor: getResultsSurfaceColor,
          backgroundImage: "none",
        },
        "& .MuiAutocomplete-option": {
          backgroundColor: "transparent",
          "&:hover, &.Mui-focused, &[data-focus='true']": {
            backgroundColor: (theme) =>
              theme.palette.mode === "dark"
                ? "rgba(255, 255, 255, 0.08) !important"
                : "rgba(0, 0, 0, 0.04) !important",
          },
        },
      })}
      renderInput={(params) => {
        const { inputProps, InputProps, ...restParams } = params;
        return (
          <TextField
            {...restParams}
            inputRef={inputRef}
            variant="outlined"
            autoFocus={autoFocus}
            sx={{
              "& .MuiOutlinedInput-root": {
                backgroundColor: "var(--shortbox-search-bg) !important",
                color: "var(--shortbox-search-color)",
              },
              "& .MuiOutlinedInput-input": {
                fontSize: "0.95rem",
                lineHeight: 1.2,
                color: "var(--shortbox-search-color) !important",
                WebkitTextFillColor: "var(--shortbox-search-color) !important",
                fontWeight: 500,
                opacity: "1 !important",
              },
            }}
            slotProps={{
              htmlInput: {
                ...inputProps,
                "aria-label": "Shortbox durchsuchen",
                "data-shortbox-search-input": "true",
                placeholder:
                  filterTokens.length > 0
                    ? "weiteren Filter eingeben…"
                    : `Suchen · ${shortcutHint}`,
              },
              input: {
                ...InputProps,
                startAdornment:
                  filterTokens.length > 0 ? (
                    <FilterQueryChips
                      tokens={filterTokens}
                      onRemoveToken={onRemoveToken}
                      onResetAll={onResetAll}
                    />
                  ) : undefined,
                endAdornment: (
                  <>
                    {resolvedLoading || navigationPending ? (
                      <CircularProgress color="inherit" size={18} />
                    ) : null}
                    <InputAdornment position="end">
                      <AppSearchIcon
                        flavor={flavor}
                        sx={{
                          fontSize: 20,
                          color: "var(--shortbox-search-color)",
                        }}
                      />
                    </InputAdornment>
                    {InputProps.endAdornment}
                  </>
                ),
              },
            }}
          />
        );
      }}
    />
  );
}
