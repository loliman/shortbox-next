import React from "react";
import Chip from "@mui/material/Chip";
import type { SxProps, Theme } from "@mui/material/styles";
import type { PreviewIssue, IssuePreviewFlags } from "./utils/issuePreviewUtils";

interface IssuePreviewChipsProps {
  issue: PreviewIssue;
  flags: IssuePreviewFlags;
  us: boolean;
  chipSx?: SxProps<Theme>;
}

export function IssuePreviewChips(props: Readonly<IssuePreviewChipsProps>) {
  const { flags, chipSx } = props;

  if (!flags.needed) {
    return null;
  }

  return <Chip key="needed" size="small" label="Benötigt" color="error" sx={chipSx} />;
}
