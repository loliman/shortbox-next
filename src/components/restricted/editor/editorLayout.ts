import { type Theme } from "@mui/material/styles";

export const editorSurfaceSx = (theme: Theme) => ({
  backgroundColor: theme.vars?.palette.background.paper ?? theme.palette.background.paper,
  border: "1px solid",
  borderColor: theme.vars?.palette.divider ?? theme.palette.divider,
  boxShadow: "none",
});

export const editorSectionSx = (theme: Theme) => ({
  px: { xs: 2, sm: 2.5 },
  py: { xs: 2, sm: 2.5 },
  borderRadius: "20px",
  ...editorSurfaceSx(theme),
});
