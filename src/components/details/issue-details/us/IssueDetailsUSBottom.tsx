import React from "react";
import Box from "@mui/material/Box";
import { Contains } from "../contains/Contains";
import { ContainsTitleSimple } from "../contains/ContainsTitleSimple";
import { IssueDetailsUSStoryDetails } from "./IssueDetailsUSStoryDetails";
import type { ItemLike } from "../contains/expanded";
import { readIssueDetailStories } from "@/src/lib/read/issue-details-read";
import {
  getIssueReadingOrderContexts,
  getIssueSeriesNavigation,
} from "@/src/services/reading-order-service";
import { ReadingOrderNavigation } from "../ReadingOrderNavigation";

interface IssueDetailsUSBottomProps {
  issue?: {
    id?: string | number | null;
    storyOwnerId?: string | number | null;
    series?: unknown;
    number?: string | number;
  };
  session?: unknown;
  [key: string]: unknown;
}

export async function IssueDetailsUSBottom(props: Readonly<IssueDetailsUSBottomProps>) {
  const issue = props.issue ?? {};
  const [rawStories, seriesNavigation, readingOrderContexts] = await Promise.all([
    issue.id && issue.storyOwnerId
      ? readIssueDetailStories({
          selectedIssueId: issue.id,
          storyOwnerId: issue.storyOwnerId,
        })
      : Promise.resolve([]),
    issue.id
      ? getIssueSeriesNavigation({
          issueId: issue.id,
          us: true,
        })
      : Promise.resolve(null),
    issue.id
      ? getIssueReadingOrderContexts({
          issueId: issue.id,
          us: true,
          includeMockFallback: false,
        })
      : Promise.resolve([]),
  ]);
  const stories = rawStories.filter((item) => Boolean(item && typeof item === "object")) as ItemLike[];

  return (
    <Box sx={{ mt: 0, display: { xs: "contents", lg: "block" } }}>
      <ReadingOrderNavigation
        seriesNavigation={seriesNavigation}
        contexts={readingOrderContexts}
        us={true}
      />
      <Box sx={{ order: { xs: 5, lg: 0 }, minWidth: 0, width: "100%" }}>
        <Contains
          {...props}
          header=""
          noEntriesHint="Dieser Ausgabe sind noch keine Geschichten zugeordnet"
          items={stories}
          itemTitle={ContainsTitleSimple}
          itemDetails={IssueDetailsUSStoryDetails}
        />
      </Box>
    </Box>
  );
}
