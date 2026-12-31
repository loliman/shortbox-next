"use client";

import React from "react";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { AppClearIcon } from "../../generic/Icons";
import type { DesignFlavor } from "../../generic/AppContext";
import type { RenderChipToken } from "../../../lib/filter-query-syntax";
import FilterQueryChips from "../FilterQueryChips";
import {
  getNodeType,
  getNodeTypeBadgeSx,
  type SearchNode,
} from "./commandGroups";

interface NormalSearchAutocompleteProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  focused: boolean;
  compactLayout: boolean;
  inContentGrid?: boolean;
  inlinePopper?: boolean;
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
  onClickToken?: (idx: number) => void;
  onResetAll: () => void;
  onSubmit?: () => void;
}

export default function NormalSearchAutocomplete(
  props: Readonly<NormalSearchAutocompleteProps>
) {
  const {
    inputRef,
    focused,
    compactLayout,
    inContentGrid = false,
    inlinePopper = false,
    autoFocus,
    shortcutHint,
    flavor,
    pattern,
    shortQuery,
    resolvedOptions,
    resolvedLoading,
    resolvedError,
    isFilterActive,
    filterTokens,
    onPatternChange,
    onActivateExpertMode,
    onSelectNode,
    onCloseNormalSearch,
    onNormalFocus,
    onRemoveToken,
    onClickToken,
    onResetAll,
    onSubmit,
  } = props;

  return (
    <Autocomplete
      size="small"
      disablePortal
      forcePopupIcon={false}
      open={focused && (resolvedOptions.length > 0 || !shortQuery || pattern.trim().length > 0)}
      slotProps={{
        popper: {
          sx:
            inContentGrid || inlinePopper
              ? {
                  zIndex: (theme) => theme.zIndex.appBar + 3,
                  pt: 1,
                }
              : {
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
          sx: (theme) => ({
            borderRadius: "20px",
            border: "1px solid",
            borderColor: theme.palette.divider,
            boxShadow: `0 12px 32px ${alpha(theme.palette.common.black, 0.14)}`,
            backdropFilter: "none",
            backgroundColor: "#ffffff",
            color: "var(--mui-palette-text-primary)",
            backgroundImage: "none",
            width: "100%",
            height: "auto",
            minHeight: "auto",
            maxHeight: "none",
            overflow: "hidden",
            ...theme.applyStyles("dark", {
              backgroundColor: "#1a1d24",
              color: "#e8eaed",
              boxShadow: `0 16px 40px ${alpha(theme.palette.common.black, 0.55)}`,
            }),
            "& .MuiAutocomplete-listbox": {
              maxHeight: inContentGrid ? "min(48dvh, 420px)" : "min(65dvh, 480px)",
              py: 1,
              px: 1,
              backgroundColor: "transparent",
            },
            "& .MuiAutocomplete-noOptions": {
              height: 100,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              width: "100%",
              fontSize: "0.95rem",
              fontWeight: 500,
              color: "text.secondary",
              p: 2,
            },
            "& .MuiAutocomplete-loading": {
              height: 100,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "100%",
              p: 2,
            },
          }),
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
        const rawLabel = option.label || "";
        const issueMatch = /^(.*?)\s+(#\S+)$/.exec(rawLabel.trim());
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
              <Box
                sx={{
                  flex: 1,
                  minWidth: 0,
                  display: "flex",
                  alignItems: "baseline",
                  gap: 0.5,
                }}
              >
                <Typography
                  component="span"
                  sx={{
                    fontSize: "0.92rem",
                    fontWeight: 500,
                    lineHeight: 1.3,
                    ...(compactLayout
                      ? {
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                          whiteSpace: "normal",
                        }
                      : {
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }),
                  }}
                >
                  {issueMatch ? issueMatch[1] : rawLabel}
                </Typography>
                {issueMatch ? (
                  <Typography
                    component="span"
                    sx={{
                      fontSize: "0.92rem",
                      fontWeight: 700,
                      color: "primary.main",
                      whiteSpace: "nowrap",
                      flexShrink: 0,
                    }}
                  >
                    {issueMatch[2]}
                  </Typography>
                ) : null}
              </Box>
              <Typography
                component="span"
                variant="caption"
                sx={{
                  px: 1.25,
                  py: 0.25,
                  borderRadius: "9999px",
                  fontSize: "0.72rem",
                  fontWeight: 600,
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
        transform: "none",
        "& .MuiOutlinedInput-root": {
          backgroundColor: inContentGrid ? "#ffffff !important" : "#f1f3f4 !important",
          borderRadius: "9999px !important",
          minHeight: inContentGrid ? 48 : 40,
          px: inContentGrid ? 2 : 1.5,
          boxShadow: inContentGrid ? "0 2px 10px rgba(0, 0, 0, 0.06)" : "none",
          transition: "box-shadow 180ms ease, border-color 180ms ease, background-color 180ms ease",
          "& input": {
            color: "var(--mui-palette-text-primary) !important",
            WebkitTextFillColor: "var(--mui-palette-text-primary) !important",
            fontWeight: 500,
            opacity: "1 !important",
          },
          "& input::placeholder": {
            color: "var(--mui-palette-text-secondary) !important",
            WebkitTextFillColor: "var(--mui-palette-text-secondary) !important",
            opacity: "0.85 !important",
          },
          "& fieldset, & .MuiOutlinedInput-notchedOutline": {
            borderRadius: "9999px !important",
            borderWidth: "1px !important",
            borderColor: isFilterActive
              ? alpha(theme.palette.primary.main, 0.6)
              : inContentGrid
                ? "rgba(0, 0, 0, 0.14) !important"
                : "transparent !important",
          },
          "&:hover:not(.Mui-focused) fieldset, &:hover:not(.Mui-focused) .MuiOutlinedInput-notchedOutline": {
            borderWidth: "1px !important",
            borderColor: isFilterActive
              ? alpha(theme.palette.primary.main, 0.75)
              : "rgba(0, 0, 0, 0.22) !important",
          },
          "&.Mui-focused fieldset, &.Mui-focused .MuiOutlinedInput-notchedOutline": {
            borderWidth: "1.5px !important",
            borderColor: "var(--mui-palette-primary-main) !important",
          },
          "&.Mui-focused": {
            boxShadow: inContentGrid
              ? "0 6px 24px rgba(0, 0, 0, 0.12)"
              : "0 2px 10px rgba(0, 0, 0, 0.08)",
            backgroundColor: "#ffffff !important",
          },
          ...theme.applyStyles("dark", {
            backgroundColor: inContentGrid
              ? "#1a1d24 !important"
              : "rgba(255, 255, 255, 0.08) !important",
            boxShadow: inContentGrid ? "0 2px 10px rgba(0, 0, 0, 0.3)" : "none",
            "& input": {
              color: "#e8eaed !important",
              WebkitTextFillColor: "#e8eaed !important",
            },
            "& input::placeholder": {
              color: "#9aa0a6 !important",
              WebkitTextFillColor: "#9aa0a6 !important",
            },
            "& fieldset, & .MuiOutlinedInput-notchedOutline": {
              borderColor: isFilterActive
                ? alpha(theme.palette.primary.main, 0.75)
                : inContentGrid
                  ? "rgba(255, 255, 255, 0.18) !important"
                  : "transparent !important",
            },
            "&:hover:not(.Mui-focused) fieldset, &:hover:not(.Mui-focused) .MuiOutlinedInput-notchedOutline": {
              borderColor: isFilterActive
                ? alpha(theme.palette.primary.main, 0.85)
                : "rgba(255, 255, 255, 0.28) !important",
            },
            "&.Mui-focused fieldset, &.Mui-focused .MuiOutlinedInput-notchedOutline": {
              borderWidth: "1.5px !important",
              borderColor: "var(--mui-palette-primary-main) !important",
            },
            "&.Mui-focused": {
              backgroundColor: "#1e222b !important",
              boxShadow: inContentGrid
                ? "0 6px 24px rgba(0, 0, 0, 0.45)"
                : "0 2px 12px rgba(0, 0, 0, 0.36)",
            },
          }),
        },
        "& .MuiAutocomplete-paper": {
          backgroundColor: "#ffffff",
          backgroundImage: "none",
          ...theme.applyStyles("dark", {
            backgroundColor: "#1a1d24",
          }),
        },
        "& .MuiAutocomplete-listbox": {
          backgroundColor: "transparent",
          backgroundImage: "none",
        },
        "& .MuiAutocomplete-option": {
          borderRadius: "12px",
          px: 1.5,
          py: 0.9,
          my: 0.25,
          backgroundColor: "transparent",
          "&:hover, &.Mui-focused, &[data-focus='true']": {
            backgroundColor: "rgba(0, 0, 0, 0.04) !important",
          },
          ...theme.applyStyles("dark", {
            "&:hover, &.Mui-focused, &[data-focus='true']": {
              backgroundColor: "rgba(255, 255, 255, 0.08) !important",
            },
          }),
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
                    : !compactLayout && shortcutHint
                      ? `Suchen · ${shortcutHint}`
                      : "Suchen",
                onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
                  inputProps.onKeyDown?.(event);
                  if (event.key === "Enter" && !event.defaultPrevented && onSubmit) {
                    event.preventDefault();
                    onSubmit();
                  }
                },
              },
              input: {
                ...InputProps,
                startAdornment:
                  filterTokens.length > 0 ? (
                    <FilterQueryChips
                      tokens={filterTokens}
                      onRemoveToken={onRemoveToken}
                      onClickToken={onClickToken}
                      onResetAll={onResetAll}
                    />
                  ) : undefined,
                endAdornment: (
                  <>
                    {resolvedLoading ? (
                      <CircularProgress color="inherit" size={18} />
                    ) : null}
                    {pattern.length > 0 ? (
                      <IconButton
                        size="small"
                        aria-label="Suche leeren"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          onPatternChange("");
                          inputRef.current?.focus();
                        }}
                        sx={{ p: 0.5, color: "text.secondary" }}
                      >
                        <AppClearIcon flavor={flavor} sx={{ fontSize: 16 }} />
                      </IconButton>
                    ) : null}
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
