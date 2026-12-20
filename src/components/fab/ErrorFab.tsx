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
        bottom: `calc(16px + ${mobileBottomOffset})`,
        right: { xs: 16, sm: 24 },
        zIndex: (theme) => theme.zIndex.speedDial,
      }}
    >
      {isHovered ? (
        <Box
          sx={{
            position: "absolute",
            right: { xs: -4, sm: 8 },
            bottom: "calc(100% + 18px)",
            maxWidth: 280,
            minWidth: 220,
            px: 2.25,
            py: 1.75,
            borderRadius: "28px",
            backgroundColor: "#fff",
            color: "#111",
            border: "3px solid #111",
            fontSize: 16,
            fontWeight: 500,
            lineHeight: 1.35,
            textAlign: "center",
            transformOrigin: "calc(100% - 34px) 100%",
            animation: "errorFabBubbleEnter 180ms cubic-bezier(0.22, 1, 0.36, 1)",
            "@keyframes errorFabBubbleEnter": {
              "0%": {
                opacity: 0,
                transform: "translateY(10px) scale(0.92)",
              },
              "100%": {
                opacity: 1,
                transform: "translateY(0) scale(1)",
              },
            },
            "&::after": {
              content: '""',
              position: "absolute",
              right: 28,
              top: "100%",
              width: 0,
              height: 0,
              borderStyle: "solid",
              borderWidth: "18px 14px 0 14px",
              borderColor: "#111 transparent transparent transparent",
            },
            "&::before": {
              content: '""',
              position: "absolute",
              right: 31,
              top: "100%",
              width: 0,
              height: 0,
              borderStyle: "solid",
              borderWidth: "13px 11px 0 11px",
              borderColor: "#fff transparent transparent transparent",
              zIndex: 1,
            },
          }}
        >
          Mit mir kannst du Fehler melden!
        </Box>
      ) : null}

      <Fab
        aria-label="Fehler melden"
        color="primary"
        onClick={handleClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onFocus={() => setIsHovered(true)}
        onBlur={() => setIsHovered(false)}
        sx={{
          position: "relative",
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
