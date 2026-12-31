"use client";

import React from "react";
import Link from "next/link";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Collapse from "@mui/material/Collapse";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import SearchIcon from "@mui/icons-material/Search";
import { buildArcFilterUrl } from "@/src/lib/url-builder";
import { buildRouteHref } from "../../generic/routeHref";
import { usePendingNavigation } from "../../generic/usePendingNavigation";
import type {
  IssueReadingOrderContext,
  ReadingOrderStepLink,
  SeriesNavigationContext,
} from "@/src/types/reading-order";

interface ReadingOrderNavigationProps {
  seriesNavigation?: SeriesNavigationContext | null;
  contexts: IssueReadingOrderContext[];
  us: boolean;
}

interface NavLinkItem {
  id: string;
  label: string;
  url: string;
}

function splitTitleAndNumber(label: string): { title: string; number: string | null } {
  const match = /^(.*?)\s+(#\S+)$/.exec(label.trim());
  if (!match) return { title: label, number: null };
  return { title: match[1], number: match[2] };
}

function getStackedBorderRadius(idx: number, isLast: boolean): string {
  if (idx === 0) {
    return isLast ? "24px" : "24px 24px 0 0";
  }
  return isLast ? "0 0 24px 24px" : "0";
}

function toArcTypeLabel(arcType?: string | null): string {
  switch ((arcType ?? "").toUpperCase()) {
    case "EVENT":
      return "Event";
    case "STORYLINE":
      return "Story Line";
    default:
      return "Story Arc";
  }
}

export function ReadingOrderNavigation(props: Readonly<ReadingOrderNavigationProps>) {
  const { seriesNavigation, contexts, us } = props;
  const hasSeriesNav = Boolean(seriesNavigation?.previous || seriesNavigation?.next);
  if (!hasSeriesNav && contexts.length === 0) return null;

  const totalCards = (hasSeriesNav ? 1 : 0) + contexts.length;

  return (
    <Box sx={{ mb: { xs: 0, lg: 2 }, order: { xs: 3, lg: 0 }, minWidth: 0, width: "100%" }}>
      {hasSeriesNav && seriesNavigation ? (
        <SeriesNeighborCard
          cardIdx={0}
          totalCards={totalCards}
          previous={seriesNavigation.previous}
          next={seriesNavigation.next}
        />
      ) : null}

      {contexts.map((ctx, contextIdx) => {
        const cardIdx = (hasSeriesNav ? 1 : 0) + contextIdx;
        const isLast = cardIdx === totalCards - 1;
        return (
          <ReadingOrderRow
            key={ctx.readingOrderId}
            ctx={ctx}
            idx={cardIdx}
            isLast={isLast}
            us={us}
          />
        );
      })}
    </Box>
  );
}

function SeriesNeighborCard(props: {
  cardIdx: number;
  totalCards: number;
  headerLabel?: string;
  previous: SeriesNavigationContext["previous"];
  next: SeriesNavigationContext["next"];
}) {
  const { cardIdx, totalCards, headerLabel, previous, next } = props;
  const isLast = cardIdx === totalCards - 1;

  return (
    <Paper
      elevation={1}
      sx={(theme) => ({
        position: "relative",
        borderRadius: getStackedBorderRadius(cardIdx, isLast),
        width: "auto",
        maxWidth: "100%",
        mb: !isLast ? 1 : 0,
        border: "1px solid",
        borderColor: theme.vars?.palette.divider ?? theme.palette.divider,
        background: "rgba(255, 255, 255, 0.75)",
        overflow: "hidden",
        boxShadow: theme.shadows[1],
        ...theme.applyStyles("dark", {
          borderColor: theme.vars?.palette.divider ?? theme.palette.divider,
          background: "rgba(18, 18, 18, 0.85)",
          boxShadow: theme.shadows[1],
        }),
      })}
    >
      {headerLabel ? (
        <Box sx={{ px: 2, pt: 1, pb: 0 }}>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontWeight: 700, letterSpacing: "0.02em" }}
          >
            {headerLabel}
          </Typography>
        </Box>
      ) : null}
      <Box
        sx={{
          px: 2,
          py: 1.25,
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          justifyContent: "space-between",
          alignItems: "center",
          gap: { xs: 1, sm: 2 },
          minWidth: 0,
          "@media (max-width:599.95px)": {
            px: 1.5,
            py: 1,
          },
        }}
      >
        <NavLinkColumn direction="previous" links={previous ? [previous] : []} />
        <NavLinkColumn direction="next" links={next ? [next] : []} />
      </Box>
    </Paper>
  );
}

function ReadingOrderRow(props: {
  ctx: IssueReadingOrderContext;
  idx: number;
  isLast: boolean;
  us: boolean;
}) {
  const { ctx, idx, isLast, us } = props;
  const { push } = usePendingNavigation();
  const [expanded, setExpanded] = React.useState(false);

  const steps =
    ctx.steps && ctx.steps.length > 0
      ? ctx.steps
      : [
          {
            currentUsLabel: ctx.currentUsLabel ?? ctx.title,
            currentPosition: ctx.currentPosition,
            previous: ctx.previous,
            next: ctx.next,
          },
        ];

  return (
    <Paper
      elevation={1}
      sx={(theme) => ({
        position: "relative",
        borderRadius: getStackedBorderRadius(idx, isLast),
        width: "auto",
        maxWidth: "100%",
        mb: isLast ? 0 : 1,
        border: "1px solid",
        borderColor: theme.vars?.palette.divider ?? theme.palette.divider,
        background: "rgba(255, 255, 255, 0.75)",
        overflow: "hidden",
        boxShadow: theme.shadows[1],
        ...theme.applyStyles("dark", {
          borderColor: theme.vars?.palette.divider ?? theme.palette.divider,
          background: "rgba(18, 18, 18, 0.85)",
          boxShadow: theme.shadows[1],
        }),
      })}
    >
      <ButtonBase
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        sx={{
          width: "100%",
          px: 2,
          py: 1.25,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          textAlign: "left",
          "@media (max-width:599.95px)": {
            px: 1.5,
            py: 1,
          },
        }}
      >
        <Box sx={{ display: "grid", rowGap: 0.3, minWidth: 0, flex: 1 }}>
          <Typography
            variant="overline"
            sx={{
              fontFamily: 'Roboto, "Helvetica Neue", Arial, sans-serif',
              fontWeight: 500,
              fontSize: "0.7rem",
              lineHeight: 1.5,
              textTransform: "uppercase",
              letterSpacing: "0.16em",
              color: "text.primary",
              opacity: 1,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {toArcTypeLabel(ctx.arcType)}
          </Typography>
          <Typography
            variant="subtitle1"
            component="div"
            sx={{
              fontFamily: 'Roboto, "Helvetica Neue", Arial, sans-serif',
              fontSize: "1rem",
              lineHeight: 1.75,
              fontWeight: 700,
              color: "text.primary",
              letterSpacing: "0.01em",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {ctx.title}
          </Typography>
        </Box>
        <IconButton
          component="span"
          aria-label={`${ctx.title} filtern`}
          title={`${ctx.title} filtern`}
          onClick={(e) => {
            e.stopPropagation();
            push(
              buildRouteHref(buildArcFilterUrl(us ? "us" : "de", ctx.title), null, {
                view: "strip",
                order: "readingorder",
                direction: "ASC",
              })
            );
          }}
          sx={{ flexShrink: 0 }}
        >
          <SearchIcon fontSize="small" />
        </IconButton>
        <Box
          sx={{
            width: 40,
            height: 40,
            borderRadius: "999px",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            color: "text.secondary",
            flexShrink: 0,
          }}
        >
          <ExpandMoreIcon
            sx={{
              fontSize: 20,
              transform: expanded ? "rotate(180deg)" : "rotate(0deg)",
              transition: "transform 180ms ease",
            }}
          />
        </Box>
      </ButtonBase>

      <Collapse in={expanded} timeout="auto" unmountOnExit>
        <Box sx={{ px: 2, pt: 0.25, pb: 1.25 }}>
          {steps.map((step, stepIdx) => (
            <React.Fragment key={`${ctx.readingOrderId}-step-${step.currentPosition}`}>
              {stepIdx > 0 ? <Divider sx={{ my: 1.25 }} /> : null}
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{
                  display: "block",
                  textAlign: "center",
                  fontSize: "0.72rem",
                  opacity: 0.78,
                  mb: 0.5,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {step.currentUsLabel}
              </Typography>
              <Box
                sx={{
                  display: "flex",
                  flexDirection: { xs: "column", sm: "row" },
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: { xs: 1, sm: 2 },
                  minWidth: 0,
                }}
              >
                <NavLinkColumn
                  direction="previous"
                  links={toStepLinks(step.previous, us)}
                  subtitle={!us ? step.previous?.usLabel : undefined}
                  subtitleUrl={!us ? step.previous?.usUrl : undefined}
                />
                <NavLinkColumn
                  direction="next"
                  links={toStepLinks(step.next, us)}
                  subtitle={!us ? step.next?.usLabel : undefined}
                  subtitleUrl={!us ? step.next?.usUrl : undefined}
                />
              </Box>
            </React.Fragment>
          ))}
        </Box>
      </Collapse>
    </Paper>
  );
}

function toStepLinks(step: ReadingOrderStepLink | null, us: boolean): NavLinkItem[] {
  if (!step) return [];
  if (us) {
    return [{ id: step.usIssueId, label: step.usLabel, url: step.usUrl }];
  }
  if (step.deTargets.length > 0) {
    return step.deTargets.map((target) => ({
      id: target.id,
      label: target.label,
      url: target.url,
    }));
  }
  return [{ id: step.usIssueId, label: `${step.usLabel} (US)`, url: step.usUrl }];
}

function NavLinkColumn(props: {
  direction: "previous" | "next";
  links: NavLinkItem[];
  subtitle?: string;
  subtitleUrl?: string;
}) {
  const { direction, links, subtitle, subtitleUrl } = props;
  if (links.length === 0) return <Box sx={{ display: { xs: "none", sm: "block" } }} />;

  const isPrevious = direction === "previous";
  const Icon = isPrevious ? ArrowBackIcon : ArrowForwardIcon;

  return (
    <Stack
      spacing={0.4}
      sx={{
        alignItems: { xs: "center", sm: isPrevious ? "flex-start" : "flex-end" },
        justifyContent: "center",
        minWidth: 0,
        maxWidth: "100%",
        flex: "1 1 auto",
      }}
    >
      {links.map((item) => {
        const { title, number } = splitTitleAndNumber(item.label);
        return (
          <Link
            key={item.id}
            href={item.url}
            title={item.label}
            aria-label={`${isPrevious ? "Vorher" : "Weiter"}: ${item.label}`}
            style={{ textDecoration: "none", color: "inherit", maxWidth: "100%", minWidth: 0 }}
          >
            <Box
              sx={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 0.75,
                minHeight: { xs: 44, sm: "auto" },
                px: { xs: 1, sm: 0 },
                py: { xs: 0.5, sm: 0 },
                maxWidth: "100%",
                minWidth: 0,
                color: "text.primary",
                "&:hover .ro-link-label": { textDecoration: "underline" },
              }}
            >
              {isPrevious ? <Icon sx={{ fontSize: 18, flexShrink: 0 }} /> : null}
              <Box
                className="ro-link-label"
                sx={{
                  display: "inline-flex",
                  alignItems: "baseline",
                  gap: 0.5,
                  minWidth: 0,
                  maxWidth: "100%",
                }}
              >
                <Typography
                  variant="subtitle1"
                  component="span"
                  sx={{
                    fontFamily: 'Roboto, "Helvetica Neue", Arial, sans-serif',
                    fontSize: "1rem",
                    lineHeight: 1.5,
                    fontWeight: 700,
                    color: "text.primary",
                    letterSpacing: "0.01em",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    minWidth: 0,
                    textAlign: { xs: "center", sm: isPrevious ? "left" : "right" },
                  }}
                >
                  {title}
                </Typography>
                {number ? (
                  <Typography
                    variant="subtitle1"
                    component="span"
                    sx={{
                      fontFamily: 'Roboto, "Helvetica Neue", Arial, sans-serif',
                      fontSize: "1rem",
                      lineHeight: 1.5,
                      fontWeight: 700,
                      color: "text.primary",
                      letterSpacing: "0.01em",
                      whiteSpace: "nowrap",
                      flexShrink: 0,
                    }}
                  >
                    {number}
                  </Typography>
                ) : null}
              </Box>
              {!isPrevious ? <Icon sx={{ fontSize: 18, flexShrink: 0 }} /> : null}
            </Box>
          </Link>
        );
      })}
      {subtitle && subtitleUrl ? (
        <Link
          href={subtitleUrl}
          title={subtitle}
          style={{
            textDecoration: "none",
            color: "inherit",
            maxWidth: "100%",
            minWidth: 0,
          }}
        >
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{
              display: "block",
              maxWidth: "100%",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              pl: { xs: 0, sm: isPrevious ? "24px" : 0 },
              pr: { xs: 0, sm: isPrevious ? 0 : "24px" },
              textAlign: { xs: "center", sm: isPrevious ? "left" : "right" },
              "&:hover": { textDecoration: "underline" },
            }}
          >
            {subtitle}
          </Typography>
        </Link>
      ) : null}
    </Stack>
  );
}
