import React from "react";
import Box from "@mui/material/Box";
import { Contains } from "../contains/Contains";
import {
  ContainsTitleDetailed,
  ContainsTitleDetailedNavigation,
} from "../contains/ContainsTitleDetailed";
import { IssueDetailsDEStoryDetails } from "./IssueDetailsDEStoryDetails";
import type { ItemLike } from "../contains/expanded";
import { readIssueDetailStories } from "@/src/lib/read/issue-details-read";
import {
  getIssueReadingOrderContexts,
  getIssueSeriesNavigation,
} from "@/src/services/reading-order-service";
import { ReadingOrderNavigation } from "../ReadingOrderNavigation";

import {
  type BundleItem,
  BundleItemTitle,
  BundleItemNavigation,
  BundleItemDetails,
} from "../sections/BundleItemAccordionSlots";

interface IssueDetailsDEBottomProps {
  issue?: IssueDetailsDeBottomIssue;
  us?: boolean;
  [key: string]: unknown;
}

type IssueDetailsDeBottomIssue = {
  id?: string | number | null;
  variantId?: string | number | null;
  storyOwnerId?: string | number | null;
  comicguideid?: string | number | null;
  series?: unknown;
  number?: string | number;
  bundleItems?: Array<Record<string, unknown>> | BundleItem[] | null;
  variant?: string | null;
};

export async function IssueDetailsDEBottom(props: Readonly<IssueDetailsDEBottomProps>) {
  const issue = props.issue ?? {};
  const activeVariantId = issue.variantId ? String(issue.variantId) : null;
  const activeVariantLabel = issue.variant || "";

  const rawBundleItems = (issue.bundleItems ?? []) as BundleItem[];
  const bundleItems = rawBundleItems.filter((item: BundleItem) => {
    if (item.fkBundleVariant && activeVariantId) {
      return item.fkBundleVariant === activeVariantId;
    }
    return (item.versionLabel || "") === activeVariantLabel;
  });

  const hasBundleItems = bundleItems.length > 0;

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
          us: false,
        })
      : Promise.resolve(null),
    issue.id
      ? getIssueReadingOrderContexts({
          issueId: issue.id,
          us: false,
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
        us={false}
      />
      <Box sx={{ order: { xs: 5, lg: 0 }, minWidth: 0, width: "100%" }}>
      {hasBundleItems ? (
        <Box sx={{ mb: 4 }}>
          <Contains
            {...props}
            header="Enthaltene Originalausgaben"
            noEntriesHint="Keine Ausgaben zugeordnet"
            items={bundleItems}
            itemTitle={BundleItemTitle}
            itemNavigation={BundleItemNavigation}
            itemDetails={BundleItemDetails}
          />
        </Box>
      ) : null}

      {stories.length > 0 || !hasBundleItems ? (
        <Contains
          {...props}
          header=""
          noEntriesHint="Dieser Ausgabe sind noch keine Geschichten zugeordnet"
          items={stories}
          itemTitle={ContainsTitleDetailed}
          itemNavigation={ContainsTitleDetailedNavigation}
          itemDetails={IssueDetailsDEStoryDetails}
        />
      ) : null}
      </Box>
    </Box>
  );
}
