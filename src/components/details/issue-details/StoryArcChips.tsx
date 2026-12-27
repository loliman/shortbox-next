"use client";

import React from "react";
import Chip from "@mui/material/Chip";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { buildArcFilterUrl } from "@/src/lib/url-builder";
import { usePendingNavigation } from "../../generic/usePendingNavigation";

type ArcLike = {
  title?: string | null;
  type?: string | null;
};

type StoryArcChipsProps = {
  arcs?: ArcLike[];
  us?: boolean;
  inline?: boolean;
  size?: "small" | "medium";
  compact?: boolean;
};

export function StoryArcChips(props: Readonly<StoryArcChipsProps>) {
  const { push } = usePendingNavigation();
  const arcs = (props.arcs ?? []).filter((arc) => Boolean(arc?.title));
  if (arcs.length === 0) return null;

  if (props.compact) {
    return (
      <Box
        sx={{
          display: "inline-flex",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 0.75,
        }}
      >
        {arcs.map((arc, index) => {
          const arcTitle = arc.title ?? "";
          const { color, type } = toArcMeta(arc.type ?? "");
          const fullLabel = `${arcTitle} (${type})`;
          const textColor =
            color === "primary"
              ? "primary.main"
              : color === "secondary"
                ? "secondary.main"
                : "info.main";

          return (
            <React.Fragment key={`${arc.type ?? "ARC"}|${arcTitle}`}>
              {index > 0 ? (
                <Typography
                  component="span"
                  aria-hidden="true"
                  sx={{
                    color: "text.disabled",
                    fontSize: "0.75rem",
                    lineHeight: 1,
                    userSelect: "none",
                  }}
                >
                  ·
                </Typography>
              ) : null}
              <Typography
                component="span"
                role="link"
                tabIndex={0}
                title={fullLabel}
                onClick={(e) => {
                  e.stopPropagation();
                  push(buildArcFilterUrl(props.us ? "us" : "de", arcTitle));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    push(buildArcFilterUrl(props.us ? "us" : "de", arcTitle));
                  }
                }}
                sx={{
                  fontFamily: 'Roboto, "Helvetica Neue", Arial, sans-serif',
                  fontSize: "0.75rem",
                  lineHeight: 1.5,
                  fontWeight: 600,
                  letterSpacing: "0.02em",
                  color: textColor,
                  cursor: "pointer",
                  "&:hover": {
                    textDecoration: "underline",
                  },
                }}
              >
                {arcTitle}
              </Typography>
            </React.Fragment>
          );
        })}
      </Box>
    );
  }

  return (
    <Box
      sx={{
        mt: props.inline ? 0 : 1,
        width: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: 1,
      }}
    >
      <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-start", gap: 1 }}>
        {arcs.map((arc) => {
          const arcTitle = arc.title ?? "";
          const { color, type } = toArcMeta(arc.type ?? "");
          const fullLabel = `${arcTitle} (${type})`;
          return (
            <Chip
              key={`${arc.type ?? "ARC"}|${arcTitle}`}
              variant="outlined"
              size={props.size ?? "medium"}
              label={fullLabel}
              title={fullLabel}
              color={color}
              onClick={(e) => {
                e.stopPropagation();
                push(
                  buildArcFilterUrl(props.us ? "us" : "de", arcTitle)
                );
              }}
            />
          );
        })}
      </Box>
    </Box>
  );
}

function toArcMeta(type: string) {
  switch (type) {
    case "EVENT":
      return { color: "primary" as const, type: "Event" };
    case "STORYLINE":
      return { color: "secondary" as const, type: "Story Line" };
    default:
      return { color: "default" as const, type: "Story Arc" };
  }
}
