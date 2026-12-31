"use client";

import React from "react";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Fab from "@mui/material/Fab";
import BugReportIcon from "@mui/icons-material/BugReport";
import { generateReportUrl, HierarchyLevel } from "../../lib/routes/hierarchy";
import type { SelectedRoot } from "../../types/domain";
import { useMobileBottomOffset } from "./useMobileBottomOffset";

interface ErrorFabProps {
  onNavigate?: (href: string) => void;
  level?: string;
  selected?: SelectedRoot;
  us?: boolean;
}

function ErrorFabView(props: Readonly<ErrorFabProps>) {
  const [isHovered, setIsHovered] = React.useState(false);
  const mobileBottomOffset = useMobileBottomOffset();
  const selected = props.selected || { us: Boolean(props.us) };
  const us = Boolean(props.us);

  if (props.level !== HierarchyLevel.ISSUE || !selected.issue) return null;

  const handleClick = () => {
    props.onNavigate?.(generateReportUrl(selected, us));
  };

  return (
    <Box
      sx={{
        position: "fixed",
        bottom: { xs: `calc(16px + ${mobileBottomOffset})`, sm: 64 },
        right: { xs: 16, sm: 24 },
        zIndex: (theme) => theme.zIndex.speedDial,
      }}
    >
      {isHovered ? (
        <Box
          sx={(theme) => ({
            position: "absolute",
            right: 0,
            bottom: "calc(100% + 12px)",
            maxWidth: 260,
            minWidth: 200,
            px: 2,
            py: 1.25,
            borderRadius: "16px",
            backgroundColor: "background.paper",
            color: "text.primary",
            border: "1px solid",
            borderColor: "divider",
            boxShadow: theme.shadows[4],
            fontSize: "0.85rem",
            fontWeight: 500,
            lineHeight: 1.35,
            textAlign: "center",
            animation: "errorFabBubbleEnter 180ms cubic-bezier(0.22, 1, 0.36, 1)",
            "@keyframes errorFabBubbleEnter": {
              "0%": {
                opacity: 0,
                transform: "translateY(8px) scale(0.95)",
              },
              "100%": {
                opacity: 1,
                transform: "translateY(0) scale(1)",
              },
            },
          })}
        >
          Fehler melden
        </Box>
      ) : null}

      <Fab
        aria-label="Fehler melden"
        color="primary"
        size="medium"
        onClick={handleClick}
        onMouseEnter={() => {
          if (globalThis.matchMedia?.("(hover: hover)")?.matches) {
            setIsHovered(true);
          }
        }}
        onMouseLeave={() => setIsHovered(false)}
        sx={{
          position: "relative",
          boxShadow: 3,
        }}
      >
        <BugReportIcon />
      </Fab>
    </Box>
  );
}

export default function ErrorFab(props: Readonly<ErrorFabProps>) {
  const router = useRouter();

  return <ErrorFabView {...props} onNavigate={(href) => router.push(href)} />;
}
