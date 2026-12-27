"use client";

import React from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Collapse from "@mui/material/Collapse";
import Fade from "@mui/material/Fade";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { getVisibleCommandGroups } from "./commandGroups";

export interface ExpertCommandHelperPanelProps {
  focused: boolean;
  validationError: string | null;
  activeCategory: string;
  onSelectCategory: (category: string) => void;
  onInsertCommand: (cmd: string) => void;
  us?: boolean;
  hasSession?: boolean;
  liveCount?: number | null;
  liveCountLoading?: boolean;
  valueSuggestions?: string[];
  valueSuggestionsLoading?: boolean;
  activeSuggestionIndex?: number;
  onSelectSuggestion?: (value: string) => void;
}

export default function ExpertCommandHelperPanel(
  props: Readonly<ExpertCommandHelperPanelProps>
) {
  const {
    focused,
    validationError,
    activeCategory,
    onSelectCategory,
    onInsertCommand,
    us,
    hasSession,
    liveCount,
    liveCountLoading,
    valueSuggestions,
    valueSuggestionsLoading,
    activeSuggestionIndex,
    onSelectSuggestion,
  } = props;

  const visibleGroups = React.useMemo(
    () => getVisibleCommandGroups({ us: Boolean(us), hasSession: Boolean(hasSession) }),
    [us, hasSession]
  );

  const effectiveActiveCategory = visibleGroups.some((g) => g.category === activeCategory)
    ? activeCategory
    : (visibleGroups[0]?.category ?? "");

  const activeGroup = visibleGroups.find((g) => g.category === effectiveActiveCategory);

  return (
    <Collapse in={focused} timeout={280} unmountOnExit>
      <Fade in={focused} timeout={280}>
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: 0.75,
          }}
        >
          {/* Row 2: Keyboard shortcuts strip */}
          <Box
            sx={(theme) => ({
              display: "flex",
              alignItems: "center",
              gap: 2,
              pt: 0.5,
              borderTop: "1px solid",
              borderColor: alpha(theme.palette.divider, 0.55),
            })}
          >
            {(
              [
                ["Enter", "Suchen"],
                ["Tab / →", "Vervollständigen"],
                ["Esc", "Beenden"],
              ] as [string, string][]
            ).map(([key, label]) => (
              <Typography
                key={key}
                variant="caption"
                sx={{
                  color: "text.disabled",
                  display: "flex",
                  alignItems: "center",
                  gap: 0.5,
                }}
              >
                <Box
                  component="kbd"
                  sx={(theme) => ({
                    px: "4px",
                    py: "1px",
                    borderRadius: "4px",
                    border: "1px solid",
                    borderColor: alpha(theme.palette.text.secondary, 0.28),
                    fontFamily: "monospace",
                    fontSize: "0.63rem",
                    fontWeight: 700,
                    color: "text.secondary",
                    bgcolor: alpha(theme.palette.text.primary, 0.04),
                    lineHeight: 1.6,
                    userSelect: "none",
                  })}
                >
                  {key}
                </Box>
                {label}
              </Typography>
            ))}

            {(liveCountLoading || typeof liveCount === "number") && (
              <Typography
                variant="caption"
                sx={{
                  ml: "auto",
                  color: "text.disabled",
                  fontVariantNumeric: "tabular-nums",
                  whiteSpace: "nowrap",
                }}
              >
                {liveCountLoading ? "Zähle…" : `${liveCount} Treffer`}
              </Typography>
            )}
          </Box>

          {/* Row 2.5: Validation error message */}
          {validationError && (
            <Box
              sx={(theme) => ({
                display: "flex",
                alignItems: "center",
                gap: 0.5,
                pt: 0.5,
                borderTop: "1px solid",
                borderColor: alpha(theme.palette.divider, 0.55),
                color: "error.main",
              })}
            >
              <Typography
                variant="caption"
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 0.5,
                  fontWeight: 600,
                }}
              >
                ⚠️ {validationError}
              </Typography>
            </Box>
          )}

          {/* Row 3: Command hints */}
          <Box
            sx={(theme) => ({
              borderTop: "1px solid",
              borderColor: alpha(theme.palette.divider, 0.55),
              pt: 1,
            })}
          >
            <Typography
              variant="caption"
              sx={{
                display: "block",
                mb: 1.25,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.09em",
                fontSize: "0.6rem",
                color: "text.disabled",
              }}
            >
              Verfügbare Befehle (Klicken zum Einfügen)
            </Typography>

            {(valueSuggestionsLoading ||
              (valueSuggestions && valueSuggestions.length > 0)) && (
              <Box
                sx={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: 0.75,
                  mb: 1.25,
                }}
              >
                {valueSuggestionsLoading &&
                (!valueSuggestions || valueSuggestions.length === 0) ? (
                  <Typography
                    variant="caption"
                    sx={{ color: "text.disabled", fontSize: "0.7rem" }}
                  >
                    Vorschläge werden geladen…
                  </Typography>
                ) : (
                  valueSuggestions?.map((val, idx) => {
                    const isActive =
                      typeof activeSuggestionIndex === "number" &&
                      activeSuggestionIndex >= 0 &&
                      idx === activeSuggestionIndex;
                    return (
                      <ButtonBase
                        key={val}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => onSelectSuggestion?.(val)}
                        sx={(theme) => ({
                          px: 1,
                          py: 0.25,
                          borderRadius: 1.5,
                          border: "1px solid",
                          borderColor: isActive
                            ? theme.palette.secondary.main
                            : alpha(theme.palette.divider, 0.9),
                          bgcolor: isActive
                            ? alpha(theme.palette.secondary.main, 0.14)
                            : alpha(theme.palette.text.primary, 0.03),
                          color: isActive ? "secondary.main" : "text.primary",
                          fontSize: "0.72rem",
                          fontWeight: isActive ? 700 : 500,
                          fontFamily: "monospace",
                          transition:
                            "background-color 120ms ease, border-color 120ms ease",
                          "&:hover": {
                            bgcolor: alpha(theme.palette.secondary.main, 0.1),
                            borderColor: alpha(theme.palette.secondary.main, 0.5),
                          },
                        })}
                      >
                        {val}
                      </ButtonBase>
                    );
                  })
                )}
              </Box>
            )}

            {/* Category Tabs */}
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                gap: 0.75,
                mb: 1.5,
                borderBottom: "1px solid",
                borderColor: "divider",
                pb: 1.25,
              }}
            >
              {visibleGroups.map((g) => (
                <Button
                  key={g.category}
                  size="small"
                  variant={
                    effectiveActiveCategory === g.category ? "contained" : "outlined"
                  }
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onSelectCategory(g.category)}
                  sx={{
                    textTransform: "none",
                    fontSize: "0.72rem",
                    py: 0.25,
                    px: 1,
                    borderRadius: 1.5,
                    fontWeight: effectiveActiveCategory === g.category ? 700 : 500,
                  }}
                >
                  {g.category}
                </Button>
              ))}
            </Box>

            {/* Active Group Items */}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
                gap: "6px 20px",
                minHeight: 120,
              }}
            >
              {activeGroup?.items.map(
                ([cmd, desc, ex]) => (
                  <ButtonBase
                    key={cmd}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onInsertCommand(cmd)}
                    sx={(theme) => ({
                      display: "flex",
                      gap: 1.5,
                      py: 0.6,
                      px: 0.75,
                      borderRadius: 1,
                      alignItems: "baseline",
                      justifyContent: "flex-start",
                      textAlign: "left",
                      borderBottom: "1px solid",
                      borderColor: "divider",
                      transition: "background-color 120ms ease",
                      "&:hover": {
                        bgcolor: alpha(theme.palette.secondary.main, 0.08),
                      },
                    })}
                  >
                    <Typography
                      component="code"
                      sx={{
                        fontFamily: "monospace",
                        fontWeight: 700,
                        fontSize: "0.76rem",
                        color: "secondary.main",
                        minWidth: 40,
                        flexShrink: 0,
                      }}
                    >
                      {cmd}
                    </Typography>
                    <Box>
                      <Typography
                        variant="caption"
                        sx={{ display: "block", fontWeight: 600, lineHeight: 1.3 }}
                      >
                        {desc}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{
                          color: "text.disabled",
                          fontFamily: "monospace",
                          fontSize: "0.63rem",
                          display: "block",
                          mt: 0.25,
                        }}
                      >
                        {ex}
                      </Typography>
                    </Box>
                  </ButtonBase>
                )
              )}
            </Box>
          </Box>
        </Box>
      </Fade>
    </Collapse>
  );
}
