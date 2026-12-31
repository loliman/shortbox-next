"use client";

import React from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

export function AdminListSkeleton({ count = 4 }: Readonly<{ count?: number }>) {
  return (
    <Stack spacing={1.25} aria-label="Lade Einträge">
      {Array.from({ length: count }).map((_, index) => (
        <Paper
          key={index}
          variant="outlined"
          sx={{
            p: { xs: 1.5, sm: 2 },
            borderRadius: "14px",
            backgroundColor: "background.paper",
          }}
        >
          <Stack spacing={1}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2 }}>
              <Skeleton variant="text" width="38%" height={24} />
              <Skeleton variant="rounded" width={92} height={26} sx={{ borderRadius: "999px" }} />
            </Box>
            <Skeleton variant="text" width="68%" height={18} />
          </Stack>
        </Paper>
      ))}
    </Stack>
  );
}

export function AdminEmptyState({
  title,
  description,
  icon,
  action,
}: Readonly<{
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}>) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: { xs: 3, sm: 4 },
        borderRadius: "16px",
        textAlign: "center",
        backgroundColor: "background.paper",
        borderStyle: "dashed",
      }}
    >
      <Stack spacing={1} alignItems="center">
        {icon ? <Box sx={{ color: "text.secondary", opacity: 0.7 }}>{icon}</Box> : null}
        <Typography variant="subtitle1" fontWeight={700}>
          {title}
        </Typography>
        {description ? (
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 460 }}>
            {description}
          </Typography>
        ) : null}
        {action ? <Box sx={{ pt: 1 }}>{action}</Box> : null}
      </Stack>
    </Paper>
  );
}
