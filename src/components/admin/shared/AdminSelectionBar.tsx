"use client";

import React from "react";
import Checkbox from "@mui/material/Checkbox";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

interface AdminSelectionBarProps {
  checked: boolean;
  indeterminate: boolean;
  disabled?: boolean;
  onToggleAll: () => void;
  summaryText: string;
  actions?: React.ReactNode;
}

export default function AdminSelectionBar({
  checked,
  indeterminate,
  disabled = false,
  onToggleAll,
  summaryText,
  actions,
}: Readonly<AdminSelectionBarProps>) {
  return (
    <Paper
      variant="outlined"
      sx={{
        px: 1.5,
        py: 0.75,
        borderRadius: "12px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 1,
        backgroundColor: "background.paper",
      }}
    >
      <Stack direction="row" alignItems="center" spacing={1}>
        <Checkbox
          size="small"
          checked={checked}
          indeterminate={indeterminate}
          disabled={disabled}
          onChange={onToggleAll}
        />
        <Typography variant="body2" color="text.secondary">
          {summaryText}
        </Typography>
      </Stack>

      {actions ? (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {actions}
        </Stack>
      ) : null}
    </Paper>
  );
}
