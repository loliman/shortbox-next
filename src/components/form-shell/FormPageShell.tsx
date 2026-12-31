"use client";

import React from "react";
import CardHeader from "@mui/material/CardHeader";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Box from "@mui/material/Box";
import type { SxProps, Theme } from "@mui/material/styles";
import { editorSectionSx } from "../restricted/editor/editorLayout";
import StickyActionBar from "./StickyActionBar";
import { useNavigationFeedbackContext } from "../generic/AppContext";
import { useMobileBottomOffset } from "../fab/useMobileBottomOffset";

interface FormPageShellProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  headerAction?: React.ReactNode;
  headerCenter?: React.ReactNode;
  headerContent?: React.ReactNode;
  headerSx?: SxProps<Theme>;
  notice?: React.ReactNode;
  tabs?: React.ReactNode;
  children: React.ReactNode;
  actions?: React.ReactNode;
  contentSx?: SxProps<Theme>;
  busy?: boolean;
  maxWidth?: number | string | false;
}

export default function FormPageShell({
  title,
  subtitle,
  headerAction,
  headerCenter,
  headerContent,
  headerSx,
  notice,
  tabs,
  children,
  actions,
  contentSx,
  busy = false,
  maxWidth = 1080,
}: Readonly<FormPageShellProps>) {
  const navigationFeedback = useNavigationFeedbackContext();
  const mobileBottomOffset = useMobileBottomOffset();
  const hasMobileBottomBar =
    mobileBottomOffset !== "env(safe-area-inset-bottom)" && mobileBottomOffset !== "0px";

  React.useEffect(() => {
    navigationFeedback.setNavigationUiLoading(busy);

    return () => {
      navigationFeedback.setNavigationUiLoading(false);
    };
  }, [busy, navigationFeedback]);

  return (
    <Stack
      spacing={2.5}
      sx={{
        minHeight: "100%",
        flex: 1,
        width: "100%",
        maxWidth: maxWidth === false ? "none" : maxWidth,
        mx: "auto",
      }}
      aria-busy={busy}
    >
      <Box
        sx={{
          px: { xs: 0.5, sm: 0.5 },
          pt: 0.5,
          pointerEvents: busy ? "none" : "auto",
        }}
      >
        <Box sx={{ position: "relative" }}>
          <CardHeader
            title={title}
            subheader={subtitle}
            action={headerAction}
            sx={{
              px: 0,
              py: 0.5,
              display: "flex",
              flexDirection: { xs: "column", sm: "row" },
              alignItems: { xs: "stretch", sm: "center" },
              gap: { xs: 1.25, sm: 1.5 },
              "& .MuiCardHeader-content": {
                minWidth: 0,
              },
              "& .MuiCardHeader-action": {
                m: 0,
                alignSelf: { xs: "flex-start", sm: "center" },
                flexShrink: 0,
              },
              ...headerSx,
            }}
            titleTypographyProps={{
              variant: "h5",
              sx: {
                fontFamily: "var(--font-outfit), sans-serif",
                fontSize: { xs: "1.45rem", sm: "1.75rem", md: "1.95rem" },
                fontWeight: 800,
                lineHeight: 1.2,
                letterSpacing: "-0.02em",
              },
            }}
            subheaderTypographyProps={{
              variant: "subtitle2",
              sx: {
                fontSize: { xs: "0.85rem", sm: "0.95rem" },
                fontWeight: 500,
                opacity: 0.72,
                mt: 0.5,
              },
            }}
          />
          {headerCenter ? (
            <Box
              sx={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                px: { xs: 8, sm: 10 },
                pointerEvents: "none",
              }}
            >
              <Box sx={{ width: "100%", maxWidth: 720, pointerEvents: "auto" }}>{headerCenter}</Box>
            </Box>
          ) : null}
        </Box>
        {headerContent ? <Box sx={{ pt: 1.5 }}>{headerContent}</Box> : null}
        {tabs ? <Box sx={{ pt: 1 }}>{tabs}</Box> : null}
      </Box>

      {notice ? (
        <Paper
          elevation={0}
          sx={(theme) => ({
            ...editorSectionSx(theme),
            backgroundColor: "background.paper",
            backgroundImage: "none",
            pointerEvents: busy ? "none" : "auto",
          })}
        >
          {notice}
        </Paper>
      ) : null}

      <Box sx={{ position: "relative", flexGrow: 1 }}>
        <Stack
          spacing={2.5}
          sx={{
            flexGrow: 1,
            pb: actions ? { xs: 10, sm: 9 } : 0,
            ...contentSx,
          }}
        >
          {children}
        </Stack>

        {busy ? (
          <Box
            aria-hidden="true"
            sx={{
              position: "absolute",
              inset: 0,
              zIndex: 1199,
              backgroundColor: "rgba(255,255,255,0.02)",
              cursor: "progress",
            }}
          />
        ) : null}
      </Box>

      {actions ? (
        <Box
          sx={{
            position: "sticky",
            bottom: hasMobileBottomBar ? `calc(${mobileBottomOffset} + 12px)` : 16,
            zIndex: 1200,
            pointerEvents: busy ? "none" : "auto",
            opacity: busy ? 0.88 : 1,
          }}
        >
          <StickyActionBar>{actions}</StickyActionBar>
        </Box>
      ) : null}
    </Stack>
  );
}
