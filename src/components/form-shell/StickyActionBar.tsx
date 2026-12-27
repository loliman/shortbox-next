import React from "react";
import Paper from "@mui/material/Paper";
import type { SxProps, Theme } from "@mui/material/styles";

interface StickyActionBarProps {
  children: React.ReactNode;
  sx?: SxProps<Theme>;
}

export default function StickyActionBar({ children, sx }: Readonly<StickyActionBarProps>) {
  let sxList: SxProps<Theme>[] = [];
  if (Array.isArray(sx)) {
    sxList = sx;
  } else if (sx) {
    sxList = [sx];
  }

  return (
    <Paper
      elevation={0}
      sx={
        [
          (theme: Theme) => ({
            position: "static",
            px: { xs: 1.5, sm: 2.5 },
            py: 1.5,
            borderRadius: "20px",
            backgroundColor: "rgba(255, 255, 255, 0.92)",
            boxShadow: "0 8px 24px rgba(0, 0, 0, 0.08)",
            border: "1px solid",
            borderColor: theme.vars?.palette.divider ?? theme.palette.divider,
            backdropFilter: "blur(12px)",
            ...theme.applyStyles("dark", {
              backgroundColor: "rgba(26, 29, 36, 0.92)",
              boxShadow: "0 10px 30px rgba(0, 0, 0, 0.42)",
            }),
          }),
          ...sxList,
        ] as SxProps<Theme>
      }
    >
      {children}
    </Paper>
  );
}
