"use client";

import React from "react";
import Link from "next/link";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import Skeleton from "@mui/material/Skeleton";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import { useResolvedImageUrl } from "../generic/useResolvedImageUrl";
import { useNearViewport } from "../generic/useNearViewport";
import { buildRouteHref } from "../generic/routeHref";
import { getIssueLabel, getIssueUrl } from "../../lib/routes/issue-presentation";
import {
  getIssuePreviewCover,
  getIssuePreviewFlags,
  getIssueVariantLabel,
  type PreviewIssue,
} from "./utils/issuePreviewUtils";
import { IssuePreviewChips } from "./IssuePreviewChips";
import { usePreviewNavigation } from "./previewNavigation";

interface IssuePreviewSmallProps {
  issue: PreviewIssue;
  us?: boolean;
  session?: unknown;
  query?: Record<string, unknown> | null;
  idx?: number;
  isLast?: boolean;
}

const NO_COVER_URL = "/nocover_preview.png";

export default function IssuePreviewSmall(props: Readonly<IssuePreviewSmallProps>) {
  const us = Boolean(props.us);
  const hasSession = Boolean(props.session);
  const variant = getIssueVariantLabel(props.issue);
  const { coverUrl, source } = getIssuePreviewCover(props.issue);
  const candidateCoverUrl = coverUrl?.trim() ? coverUrl : NO_COVER_URL;
  const { isNearViewport, setElement } = useNearViewport();
  const { resolvedUrl: effectiveCoverUrl, isLoading: isCoverLoading } = useResolvedImageUrl(
    candidateCoverUrl,
    NO_COVER_URL,
    { enabled: isNearViewport }
  );
  const usesFallbackCover = effectiveCoverUrl === NO_COVER_URL;
  const showsOriginalStoryCover = source === "original-story" && !usesFallbackCover;
  const flags = getIssuePreviewFlags(props.issue, us, hasSession);
  const url = buildRouteHref(getIssueUrl(props.issue, us), props.query);
  const issueLabel = getIssueLabel(props.issue);
  const issueLabelMatch = /^(.*?)\s+(#\S+)$/.exec(issueLabel.trim());
  const issueTitlePart = issueLabelMatch ? issueLabelMatch[1] : issueLabel;
  const issueNumberPart = issueLabelMatch ? issueLabelMatch[2] : null;
  const { isNavigating, handleClick } = usePreviewNavigation(url);
  let backgroundImage = `url(${effectiveCoverUrl})`;
  if (isCoverLoading) {
    backgroundImage =
      "linear-gradient(110deg, rgba(0, 0, 0, 0.04) 25%, rgba(0, 0, 0, 0.14) 50%, rgba(0, 0, 0, 0.04) 75%)";
  } else if (usesFallbackCover) {
    backgroundImage = `linear-gradient(rgba(255,255,255,0.08), rgba(255,255,255,0.08)), url(${NO_COVER_URL})`;
  }
  let darkBackgroundImage = `url(${effectiveCoverUrl})`;
  if (isCoverLoading) {
    darkBackgroundImage =
      "linear-gradient(110deg, rgba(255, 255, 255, 0.04) 25%, rgba(255, 255, 255, 0.2) 50%, rgba(255, 255, 255, 0.04) 75%)";
  } else if (usesFallbackCover) {
    darkBackgroundImage = `linear-gradient(rgba(20,20,19,0.08), rgba(20,20,19,0.08)), url(${NO_COVER_URL})`;
  }
  const coverOverlay =
    effectiveCoverUrl === NO_COVER_URL
      ? {
          content: '""',
          position: "absolute",
          inset: 0,
          background: "linear-gradient(135deg, rgba(0,0,0,0.06), rgba(0,0,0,0) 45%)",
        }
      : undefined;
  const darkCoverOverlay =
    effectiveCoverUrl === NO_COVER_URL
      ? {
          background:
            "linear-gradient(135deg, rgba(255,255,255,0.05), rgba(255,255,255,0) 45%)",
        }
      : undefined;
  const provisionalCoverOverlay = showsOriginalStoryCover
    ? {
        content: '""',
        position: "absolute",
        inset: 0,
        background:
          "linear-gradient(rgba(255,255,255,0.28), rgba(255,255,255,0.28)), linear-gradient(135deg, rgba(255,255,255,0.18), rgba(255,255,255,0.02) 52%)",
        pointerEvents: "none",
      }
    : coverOverlay;
  const provisionalDarkCoverOverlay = showsOriginalStoryCover
    ? {
        background:
          "linear-gradient(rgba(20,20,19,0.3), rgba(20,20,19,0.3)), linear-gradient(135deg, rgba(255,255,255,0.08), rgba(255,255,255,0.01) 52%)",
      }
    : darkCoverOverlay;

  return (
    <Card
      ref={setElement}
      className="issue-preview-card"
      sx={(theme) => ({
        backgroundColor: "background.paper",
        overflow: "hidden",
        position: "relative",
        borderRadius: { xs: "12px", sm: "16px" },
        border: "1px solid",
        borderColor: "divider",
        transition: "transform 260ms cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 260ms cubic-bezier(0.2, 0.8, 0.2, 1), border-color 260ms ease, opacity 180ms ease",
        opacity: isNavigating ? 0.76 : 1,
        "&:hover": {
          transform: "translateY(-4px)",
          boxShadow: "0 12px 20px -10px rgba(0,0,0,0.12), 0 10px 15px -3px rgba(0,0,0,0.06)",
          borderColor: "text.secondary",
          "& .cover-image-box": {
            transform: "scale(1.035)",
          },
        },
        ...theme.applyStyles("dark", {
          "&:hover": {
            boxShadow: "0 20px 25px -5px rgba(0,0,0,0.45), 0 10px 10px -5px rgba(0,0,0,0.3)",
          },
        }),
      })}
    >
      <CardActionArea
        component={Link}
        href={url}
        aria-busy={isNavigating}
        onClick={handleClick}
        sx={{
          height: "100%",
          display: "flex",
          alignItems: "stretch",
          transform: isNavigating ? "scale(0.992)" : "scale(1)",
          transition: "transform 180ms ease",
        }}
      >
        <CardContent sx={{ display: "flex", flexDirection: "column", flex: 1, p: 0, minWidth: 0 }}>
          <Box
            className="cover-image-box"
            sx={(theme) => ({
              position: "relative",
              overflow: "hidden",
              aspectRatio: "1 / 1.5",
              width: "100%",
              backgroundColor: "rgba(0, 0, 0, 0.04)",
              backgroundImage,
              backgroundRepeat: "no-repeat",
              backgroundPosition: isCoverLoading ? "200% 0" : "center",
              backgroundSize: isCoverLoading ? "220% 100%" : "cover",
              transition: "transform 350ms cubic-bezier(0.2, 0.8, 0.2, 1)",
              animation: isCoverLoading ? "coverShimmer 1.4s ease-in-out infinite" : undefined,
              "@keyframes coverShimmer": {
                "0%": { backgroundPosition: "220% 0" },
                "100%": { backgroundPosition: "-20% 0" },
              },
              "&::after": provisionalCoverOverlay,
              "&::before": {
                content: '""',
                position: "absolute",
                inset: 0,
                background:
                  "radial-gradient(circle at 12% 14%, rgba(255,255,255,0.18), rgba(255,255,255,0) 38%)",
                mixBlendMode: "multiply",
                opacity: 0.45,
                pointerEvents: "none",
              },
              ...theme.applyStyles("dark", {
                backgroundColor: "rgba(0, 0, 0, 0.3)",
                backgroundImage: darkBackgroundImage,
                "&::after": provisionalDarkCoverOverlay,
                "&::before": {
                  mixBlendMode: "screen",
                },
              }),
            })}
          >
            {showsOriginalStoryCover ? (
              <Chip
                label="Vorläufiges Cover"
                size="small"
                sx={(theme) => ({
                  position: "absolute",
                  top: { xs: 6, sm: 10 },
                  right: { xs: 6, sm: 10 },
                  zIndex: 1,
                  height: { xs: 20, sm: 22 },
                  borderRadius: "9999px",
                  fontWeight: 600,
                  fontSize: { xs: "0.66rem", sm: "0.75rem" },
                  backdropFilter: "blur(8px)",
                  backgroundColor: "rgba(255,255,255,0.9)",
                  color: "text.primary",
                  "& .MuiChip-label": {
                    px: { xs: 0.85, sm: 1.25 },
                  },
                  ...theme.applyStyles("dark", {
                    backgroundColor: "rgba(17,17,17,0.84)",
                    color: "#fff",
                  }),
                })}
              />
            ) : null}
          </Box>

          <Box
            sx={{
              px: { xs: 1, sm: 1.5 },
              pt: { xs: 0.9, sm: 1.25 },
              pb: { xs: 0.9, sm: 1.25 },
              display: "flex",
              flexDirection: "column",
              gap: 0.5,
              minWidth: 0,
            }}
          >
            <Stack spacing={0.2} sx={{ minWidth: 0 }}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: 0.75,
                  minWidth: 0,
                }}
              >
                <Typography
                  variant="subtitle1"
                  sx={{
                    fontSize: { xs: "0.82rem", sm: "0.95rem" },
                    lineHeight: 1.28,
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                    fontWeight: 600,
                    color: "text.primary",
                    minWidth: 0,
                    flex: 1,
                  }}
                >
                  {issueTitlePart}
                </Typography>
                {issueNumberPart ? (
                  <Typography
                    component="span"
                    sx={{
                      fontSize: { xs: "0.78rem", sm: "0.88rem" },
                      lineHeight: 1.28,
                      fontWeight: 700,
                      color: "primary.main",
                      whiteSpace: "nowrap",
                      flexShrink: 0,
                    }}
                  >
                    {issueNumberPart}
                  </Typography>
                ) : null}
              </Box>

              {variant ? (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  noWrap
                  sx={{
                    fontSize: "0.76rem",
                  }}
                >
                  {variant}
                </Typography>
              ) : null}
            </Stack>

            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                gap: 0.5,
                alignItems: "center",
                "&:empty": {
                  display: "none",
                },
              }}
            >
              <IssuePreviewChips issue={props.issue} flags={flags} us={us} chipSx={SINGLE_LINE_CHIP_SX} />
            </Box>
          </Box>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}

export function IssuePreviewPlaceholderSmall(props: Readonly<{ idx?: number; isLast?: boolean }>) {
  const widths = ["84%", "72%", "68%", "78%", "62%"] as const;
  const width = widths[(props.idx ?? 0) % widths.length];

  return (
    <Card
      className="issue-preview-card"
      sx={(theme) => ({
        overflow: "hidden",
        borderRadius: "12px",
        backgroundColor: "background.paper",
        border: "1px solid",
        borderColor: "divider",
        ...theme.applyStyles("dark", {
          backgroundColor: "rgba(16, 16, 16, 0.96)",
        }),
      })}
    >
      <CardActionArea
        component="div"
        sx={{ height: "100%", display: "flex", alignItems: "stretch" }}
      >
        <CardContent sx={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, p: 0 }}>
          <Box
            sx={(theme) => ({
              position: "relative",
              aspectRatio: "1 / 1.5",
              width: "100%",
              backgroundColor: "rgba(0, 0, 0, 0.04)",
              backgroundImage:
                "linear-gradient(120deg, rgba(0,0,0,0.06), rgba(0,0,0,0.02))",
              ...theme.applyStyles("dark", {
                backgroundColor: "rgba(0, 0, 0, 0.3)",
                backgroundImage:
                  "linear-gradient(120deg, rgba(255,255,255,0.04), rgba(255,255,255,0.01))",
              }),
            })}
          >
            <Box
              sx={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                p: 1.25,
                background:
                  "linear-gradient(180deg, rgba(20,20,19,0) 0%, rgba(20,20,19,0.92) 100%)",
              }}
            >
              <Skeleton
                variant="text"
                width={width}
                height={26}
                sx={(theme) => ({
                  bgcolor: "rgba(0,0,0,0.18)",
                  ...theme.applyStyles("dark", {
                    bgcolor: "rgba(255,255,255,0.2)",
                  }),
                })}
              />
              <Skeleton
                variant="text"
                width="42%"
                height={18}
                sx={(theme) => ({
                  bgcolor: "rgba(0,0,0,0.14)",
                  ...theme.applyStyles("dark", {
                    bgcolor: "rgba(255,255,255,0.16)",
                  }),
                })}
              />
            </Box>
          </Box>
          <Box
            sx={(theme) => ({
              display: "flex",
              flexWrap: "nowrap",
              gap: 0.75,
              minHeight: 56,
              alignItems: "center",
              marginTop: "auto",
              px: 1.5,
              py: 1.25,
              overflow: "hidden",
              backgroundColor: "rgba(228, 228, 228, 0.58)",
              ...theme.applyStyles("dark", {
                backgroundColor: "rgba(24, 24, 24, 0.84)",
              }),
            })}
          >
            <Skeleton variant="rounded" width={96} height={24} />
            <Skeleton variant="rounded" width={104} height={24} />
          </Box>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}

const SINGLE_LINE_CHIP_SX = {
  minWidth: 0,
  maxWidth: "100%",
  flexShrink: 1,
  "& .MuiChip-label": {
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    fontSize: "clamp(0.54rem, 0.5rem + 0.15vw, 0.72rem)",
  },
} as const;
