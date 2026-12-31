"use client";

import React from "react";
import Typography from "@mui/material/Typography";
import Chip from "@mui/material/Chip";
import Box from "@mui/material/Box";
import { generateLabel } from "../../../../lib/routes/hierarchy";
import { IssueReferenceInline } from "../../../generic/IssueNumberInline";
import type { SelectedRoot } from "../../../../types/domain";
import { StoryArcChips } from "../StoryArcChips";

type ContainsTitleSimpleItem = {
  addinfo?: string | null;
  number?: string | number | null;
  legacy_number?: string | null;
  series?: {
    title?: string;
    volume?: number;
    startyear?: number;
    publisher?: { name?: string };
  } | null;
  title?: string | null;
  onlyoneprint?: boolean;
  onlytb?: boolean;
  parent?: {
    issue?: {
      arcs?: Array<{ title?: string | null; type?: string | null } | null> | null;
    } | null;
  } | null;
  issue?: {
    arcs?: Array<{ title?: string | null; type?: string | null } | null> | null;
  } | null;
  children?: unknown[] | null;
  reprintOf?: unknown;
  reprints?: unknown[] | null;
  collectedmultipletimes?: boolean;
  collected?: boolean;
};

type ContainsTitleSimpleProps = {
  item: ContainsTitleSimpleItem;
  us?: boolean;
  simple?: boolean;
  compactLayout?: boolean;
  isPhone?: boolean;
  isTablet?: boolean;
  isTabletLandscape?: boolean;
  drawerOpen?: boolean;
  session?: unknown;
};

export function ContainsTitleSimple(props: Readonly<ContainsTitleSimpleProps>) {
  const item = props.item;
  const children = Array.isArray(item.children) ? item.children : [];
  const reprints = Array.isArray(item.reprints) ? item.reprints : [];
  const hasIssueReference = Boolean(item.series);
  const storyTitle = readContainsText(item.title);
  const publicationFallback = buildPublicationFallback({
    childrenCount: children.length,
    us: Boolean(props.us),
  });
  const subtitleText = props.us ? publicationFallback : (item.addinfo ?? "");
  const storyArcsRaw = Array.isArray(item.parent?.issue?.arcs)
    ? item.parent.issue.arcs
    : Array.isArray(item.issue?.arcs)
      ? item.issue.arcs
      : [];
  const storyArcs = storyArcsRaw.filter(
    (arc): arc is { title?: string | null; type?: string | null } =>
      Boolean(arc && typeof arc === "object")
  );
  const actionChips = buildSimpleActionChips({
    item,
    reprintsCount: reprints.length,
    hasSession: Boolean(props.session),
  });

  const hasGermanPublications = Boolean(props.us) && children.length > 0;

  return (
    <Box
      data-testid="story-header"
      sx={{
        width: "100%",
        minHeight: hasGermanPublications ? 40 : undefined,
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
        justifyContent: "space-between",
        alignItems: { xs: "stretch", md: hasGermanPublications ? "center" : "flex-start" },
        gap: 1,
      }}
    >
      <Box
        sx={{
          minWidth: 0,
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
        }}
      >
        <Box sx={{ display: "grid", rowGap: 0.3 }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-start",
              gap: 1,
              flexWrap: "wrap",
            }}
          >
            <Typography
              variant={hasGermanPublications ? "subtitle2" : "overline"}
              sx={{
                fontFamily: 'Roboto, "Helvetica Neue", Arial, sans-serif',
                fontWeight: hasGermanPublications ? 700 : 500,
                fontSize: hasGermanPublications ? "0.86rem" : "0.7rem",
                lineHeight: hasGermanPublications ? 1.4 : 1.5,
                textTransform: "uppercase",
                letterSpacing: hasGermanPublications ? "0.1em" : "0.16em",
                textAlign: "left",
                color: "text.primary",
                opacity: 1,
              }}
            >
              {storyTitle === "" ? "Story" : storyTitle}
            </Typography>
          </Box>
          {storyArcs.length > 0 ? (
            <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", my: 0.25 }}>
              <StoryArcChips arcs={storyArcs} us={props.us} inline compact />
            </Box>
          ) : null}
          {hasIssueReference ? (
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
                opacity: 1,
              }}
            >
              <IssueReferenceInline
                seriesLabel={
                  item.series
                    ? generateLabel({ series: item.series as SelectedRoot["series"] })
                    : undefined
                }
                number={item.number}
                legacy_number={item.legacy_number}
              />
            </Typography>
          ) : null}
          {subtitleText ? (
            <Typography
              sx={{
                fontFamily: 'Roboto, "Helvetica Neue", Arial, sans-serif',
                fontSize: "1rem",
                lineHeight: 1.75,
                fontWeight: 700,
                color: "text.primary",
                letterSpacing: "0.01em",
                opacity: 1,
              }}
            >
              {subtitleText}
            </Typography>
          ) : null}
        </Box>

        {actionChips.length > 0 && (
          <Box
            sx={{
              mt: 1,
              pt: 0.75,
              display: { xs: "flex", md: "none" },
              flexWrap: "wrap",
              gap: 0.6,
              alignItems: "center",
            }}
          >
            {actionChips}
          </Box>
        )}
      </Box>

      {actionChips.length > 0 && (
        <Box
          sx={{
            display: { xs: "none", md: "flex" },
            ml: "auto",
            alignSelf: "center",
            flexWrap: "wrap",
            gap: 0.6,
            justifyContent: "flex-end",
            alignItems: "center",
          }}
        >
          {actionChips}
        </Box>
      )}
    </Box>
  );
}

function buildPublicationFallback({
  childrenCount,
  us,
}: {
  childrenCount: number;
  us: boolean;
}): string {
  if (!us) return "Story";
  if (childrenCount <= 0) return "Nicht auf deutsch erschienen";

  return "";
}

function buildSimpleActionChips({
  item,
  reprintsCount,
  hasSession,
}: {
  item: ContainsTitleSimpleItem;
  reprintsCount: number;
  hasSession: boolean;
}): React.ReactElement[] {
  const chips: React.ReactElement[] = [];

  if (item.onlytb && !item.parent) {
    chips.push(<Chip key="onlytb" label="Nur in Taschenbuch" color="primary" />);
  }

  if (item.reprintOf) {
    chips.push(<Chip key="reprintof" label="Nachdruck" color="default" />);
  }

  if (reprintsCount > 0) {
    chips.push(<Chip key="reprints" label="Nachgedruckt" color="default" />);
  }

  if (item.collectedmultipletimes && hasSession) {
    chips.push(
      <Chip key="collectedmultiple" color="warning" label="Mehrfach gesammelt" />
    );
  }

  return chips;
}

function readContainsText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value).trim();
  return "";
}
