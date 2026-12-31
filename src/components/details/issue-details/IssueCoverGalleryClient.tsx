"use client";

import React from "react";
import Box from "@mui/material/Box";
import Collapse from "@mui/material/Collapse";
import IconButton from "@mui/material/IconButton";
import AddIcon from "@mui/icons-material/Add";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { useRouter } from "next/navigation";
import { IssueCover } from "./IssueCover";
import { getIssueUrl } from "../../../lib/routes/issue-presentation";
import { buildRouteHref } from "../../generic/routeHref";
import type { PreviewIssue } from "../../issue-preview/utils/issuePreviewUtils";
import { buildIssueVariantKey } from "./utils/issueDetailsUtils";

interface IssueCoverGalleryClientProps {
  us: boolean;
  issues: PreviewIssue[];
  activeFormat?: string;
  activeVariant?: string;
  query?: Record<string, unknown> | null;
  embedded?: boolean;
}

export function IssueCoverGalleryClient(props: Readonly<IssueCoverGalleryClientProps>) {
  const router = useRouter();
  const [coverExpanded, setCoverExpanded] = React.useState(true);
  const maxIndex = Math.max(0, props.issues.length - 1);
  const activeIssueKey = buildIssueVariantKey({
    format: props.activeFormat ?? null,
    variant: props.activeVariant ?? null,
  });
  const activeIndex = React.useMemo(() => {
    const idx = props.issues.findIndex((item) => buildIssueVariantKey(item) === activeIssueKey);
    return Math.max(0, idx);
  }, [activeIssueKey, props.issues]);
  const activeIssue = props.issues[activeIndex] || props.issues[0];

  if (!activeIssue) return null;

  const navigateToIssue = (index: number) => {
    const issue = props.issues[index];
    if (!issue) return;
    router.push(buildRouteHref(getIssueUrl(issue, props.us), props.query));
  };

  return (
    <>
      <Box sx={{ display: { xs: "none", lg: "block" }, width: "100%" }}>
            <IssueCoverGalleryFrame
              us={props.us}
              activeIssue={activeIssue}
              activeIndex={activeIndex}
              maxIndex={maxIndex}
              issues={props.issues}
              onNavigate={navigateToIssue}
              embedded={props.embedded}
            />
          </Box>

      <Box sx={{ display: { xs: "block", lg: "none" }, width: "100%" }}>
        <Box sx={{ width: "100%", maxWidth: "min(100%, 480px)", mx: "auto", position: "relative" }}>
          <IconButton
            size="small"
            aria-label={coverExpanded ? "Cover einklappen" : "Cover ausklappen"}
            onClick={(event) => {
              event.stopPropagation();
              setCoverExpanded((prev) => !prev);
            }}
            sx={{
              position: "absolute",
              top: coverExpanded ? 8 : 2,
              right: 8,
              zIndex: 2,
              color: "common.white",
              width: coverExpanded ? 36 : 22,
              height: coverExpanded ? 36 : 22,
              bgcolor: "rgba(0,0,0,0.56)",
              border: "1px solid rgba(255,255,255,0.35)",
              backdropFilter: "blur(6px)",
              "&:hover": { bgcolor: "rgba(0,0,0,0.72)" },
              transform: coverExpanded ? "rotate(45deg)" : "rotate(0deg)",
              transition: "transform 180ms ease, width 180ms ease, height 180ms ease, top 180ms ease",
            }}
          >
            <AddIcon sx={{ fontSize: coverExpanded ? 20 : 16 }} />
          </IconButton>
          <Collapse
            in={coverExpanded}
            collapsedSize="25px"
            sx={{
              borderRadius: (theme) => `${Number(theme.shape.borderRadius) || 12}px`,
              overflow: "hidden",
            }}
          >
            <IssueCoverGalleryFrame
              us={props.us}
              activeIssue={activeIssue}
              activeIndex={activeIndex}
              maxIndex={maxIndex}
              issues={props.issues}
              onNavigate={navigateToIssue}
              embedded={props.embedded}
            />
          </Collapse>
        </Box>
      </Box>
    </>
  );
}

function IssueCoverGalleryFrame(props: Readonly<{
  us: boolean;
  activeIssue: PreviewIssue;
  activeIndex: number;
  maxIndex: number;
  issues: PreviewIssue[];
  onNavigate: (index: number) => void;
  embedded?: boolean;
}>) {
  const touchStartRef = React.useRef<{ x: number; y: number } | null>(null);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (props.issues.length <= 1 || e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || props.issues.length <= 1 || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    if (dx < 0 && props.activeIndex < props.maxIndex) {
      props.onNavigate(props.activeIndex + 1);
    } else if (dx > 0 && props.activeIndex > 0) {
      props.onNavigate(props.activeIndex - 1);
    }
  };

  return (
    <Box
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      sx={{ position: "relative", width: "100%", paddingTop: "150%" }}
    >
      <Box sx={{ position: "absolute", inset: 0 }}>
        <IssueCover us={props.us} issue={props.activeIssue} embedded={props.embedded} />
      </Box>

      {props.issues.length > 1 ? (
        <>
          {props.activeIndex > 0 ? (
            <IconButton
              aria-label="Vorheriges Cover"
              onClick={(event) => {
                event.stopPropagation();
                props.onNavigate(Math.max(0, props.activeIndex - 1));
              }}
              sx={coverGalleryArrowSx("left")}
            >
              <ChevronLeftIcon />
            </IconButton>
          ) : null}

          {props.activeIndex < props.maxIndex ? (
            <IconButton
              aria-label="Nächstes Cover"
              onClick={(event) => {
                event.stopPropagation();
                props.onNavigate(Math.min(props.maxIndex, props.activeIndex + 1));
              }}
              sx={coverGalleryArrowSx("right")}
            >
              <ChevronRightIcon />
            </IconButton>
          ) : null}
        </>
      ) : null}
    </Box>
  );
}

function coverGalleryArrowSx(side: "left" | "right") {
  return {
    position: "absolute",
    top: "50%",
    [side]: 8,
    transform: "translateY(-50%)",
    zIndex: 2,
    color: "common.white",
    bgcolor: "rgba(0,0,0,0.56)",
    border: "1px solid rgba(255,255,255,0.35)",
    backdropFilter: "blur(6px)",
    width: 40,
    height: 40,
    "&:hover": {
      bgcolor: "rgba(0,0,0,0.72)",
    },
  };
}
