import { alpha, createTheme, type Shadows } from "@mui/material/styles";

export type AppThemeMode = "light" | "dark";

type ThemeTokens = {
  bg: string;
  paperBg: string;
  text: string;
  textSecondary: string;
  border: string;
  rowHover: string;
  link: string;
};

function getThemeTokens(mode: AppThemeMode, flavor: "mac" | "material"): ThemeTokens {
  if (flavor === "mac") {
    if (mode === "dark") {
      return {
        bg: "#111318",
        paperBg: "#1a1d24",
        text: "#e8eaed",
        textSecondary: "#9aa0a6",
        border: "#2d3139",
        rowHover: "#242832",
        link: "#fb7185",
      };
    }
    return {
      bg: "#f8f9fa",
      paperBg: "#ffffff",
      text: "#1f1f1f",
      textSecondary: "#5f6368",
      border: "#e0e3e7",
      rowHover: "#f1f3f4",
      link: "#e11d48",
    };
  }

  // Material MD3
  if (mode === "dark") {
    return {
      bg: "#141218",
      paperBg: "#211f26",
      text: "#e6e1e5",
      textSecondary: "#cac4d0",
      border: "#49454f",
      rowHover: "#2b2930",
      link: "#d0bcff",
    };
  }

  return {
    bg: "#fef7ff",
    paperBg: "#f3edf7",
    text: "#1d1b20",
    textSecondary: "#49454f",
    border: "#cac4d0",
    rowHover: "#e8def8",
    link: "#6750a4",
  };
}

function createPalette(mode: AppThemeMode, flavor: "mac" | "material") {
  const tokens = getThemeTokens(mode, flavor);

  return {
    mode,
    primary: flavor === "mac" ? {
      main: mode === "dark" ? "#fb7185" : "#e11d48",
      light: mode === "dark" ? "#fda4af" : "#f43f5e",
      dark: mode === "dark" ? "#f43f5e" : "#be123c",
      contrastText: mode === "dark" ? "#111318" : "#ffffff",
    } : {
      main: mode === "dark" ? "#d0bcff" : "#6750a4",
      light: mode === "dark" ? "#eaddff" : "#825ee4",
      dark: mode === "dark" ? "#381e72" : "#4f378b",
    },
    secondary: flavor === "mac" ? {
      main: mode === "dark" ? "#fb7185" : "#e11d48",
      light: mode === "dark" ? "#fda4af" : "#f43f5e",
      dark: mode === "dark" ? "#f43f5e" : "#be123c",
      contrastText: mode === "dark" ? "#111318" : "#ffffff",
    } : {
      main: mode === "dark" ? "#ccc2dc" : "#625b71",
      light: "#e8def8",
      dark: "#4a4458",
    },
    background: {
      default: tokens.bg,
      paper: tokens.paperBg,
    },
    text: {
      primary: tokens.text,
      secondary: tokens.textSecondary,
    },
    divider: tokens.border,
    AppBar: {
      defaultBg: flavor === "mac" ? "transparent" : (mode === "dark" ? "#211f26" : "#6750a4"),
      darkBg: flavor === "mac" ? "transparent" : "#211f26",
      darkColor: tokens.text,
    },
  };
}

function chipAccentStyles(
  themeMode: AppThemeMode,
  color: string | undefined,
  variant: string | undefined
) {
  if (themeMode !== "dark" || variant === "outlined") return {};

  const accents: Record<string, { bgTop: string; bgBottom: string; border: string; text: string }> = {
    primary: {
      bgTop: "rgba(212, 163, 115, 0.25)",
      bgBottom: "rgba(212, 163, 115, 0.15)",
      border: "rgba(226, 180, 140, 0.35)",
      text: "#f0d5be",
    },
    secondary: {
      bgTop: "rgba(255, 70, 100, 0.25)",
      bgBottom: "rgba(255, 70, 100, 0.15)",
      border: "rgba(255, 120, 140, 0.35)",
      text: "#ff9fb1",
    },
    success: {
      bgTop: "rgba(74, 222, 128, 0.22)",
      bgBottom: "rgba(74, 222, 128, 0.14)",
      border: "rgba(134, 239, 172, 0.35)",
      text: "#b6f5c8",
    },
    info: {
      bgTop: "rgba(56, 189, 248, 0.22)",
      bgBottom: "rgba(56, 189, 248, 0.14)",
      border: "rgba(125, 211, 252, 0.35)",
      text: "#b7ebff",
    },
    warning: {
      bgTop: "rgba(251, 191, 36, 0.22)",
      bgBottom: "rgba(251, 191, 36, 0.14)",
      border: "rgba(253, 224, 71, 0.35)",
      text: "#ffe6a6",
    },
    default: {
      bgTop: "rgba(148, 163, 184, 0.2)",
      bgBottom: "rgba(148, 163, 184, 0.12)",
      border: "rgba(203, 213, 225, 0.28)",
      text: "#d5deea",
    },
  };

  const accent = accents[color || "default"] || accents.default;
  return {
    background: `linear-gradient(180deg, ${accent.bgTop}, ${accent.bgBottom})`,
    border: `1px solid ${accent.border}`,
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.08)",
    color: accent.text,
  };
}

const customShadows = Array(25).fill("none") as unknown as Shadows;
customShadows[0] = "none";
customShadows[1] = "0 1px 2px rgba(0, 0, 0, 0.04)";
customShadows[2] = "0 4px 12px rgba(0, 0, 0, 0.05)";
customShadows[3] = "0 8px 20px rgba(0, 0, 0, 0.06)";
customShadows[4] = "0 10px 24px rgba(0, 0, 0, 0.07)";
customShadows[6] = "0 12px 28px rgba(0, 0, 0, 0.08)";
customShadows[8] = "0 16px 36px rgba(0, 0, 0, 0.09)";
customShadows[12] = "0 20px 48px rgba(0, 0, 0, 0.1)";
customShadows[16] = "0 24px 60px rgba(0, 0, 0, 0.12)";
customShadows[24] = "0 32px 72px rgba(0, 0, 0, 0.15)";
for (let i = 1; i < 25; i++) {
  if (customShadows[i] === "none") {
    customShadows[i] = `0 ${i * 2}px ${i * 4}px rgba(0,0,0,0.05)`;
  }
}

const defaultTheme = createTheme();

export function getAppTheme(flavor: "mac" | "material" = "mac") {
  return createTheme({
    cssVariables: {
      colorSchemeSelector: '[data-theme="%s"]',
    },
    shadows: flavor === "mac" ? customShadows : defaultTheme.shadows,
    colorSchemes: {
      light: {
        palette: createPalette("light", flavor),
      },
      dark: {
        palette: createPalette("dark", flavor),
      },
    },
    shape: {
      borderRadius: flavor === "mac" ? 16 : 16,
    },
    typography: {
      fontFamily: flavor === "mac"
        ? '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "SF Pro", "Segoe UI", Helvetica, Arial, sans-serif'
        : 'var(--font-outfit), Roboto, "Helvetica Neue", Arial, sans-serif',
      h5: {
        fontFamily: flavor === "mac"
          ? '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro", sans-serif'
          : 'var(--font-outfit), Roboto, sans-serif',
        fontWeight: 700,
      },
      h6: {
        fontFamily: flavor === "mac"
          ? '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro", sans-serif'
          : 'var(--font-outfit), Roboto, sans-serif',
        fontWeight: 700,
      },
      subtitle1: {
        fontFamily: flavor === "mac"
          ? '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro", sans-serif'
          : 'var(--font-outfit), Roboto, sans-serif',
        fontWeight: 600,
      },
      button: {
        fontFamily: flavor === "mac"
          ? '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro", sans-serif'
          : 'var(--font-outfit), Roboto, sans-serif',
        textTransform: "none",
        fontWeight: flavor === "mac" ? 500 : 600,
      },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: (theme) => ({
          html: {
            scrollbarWidth: "thin",
            scrollbarColor:
              theme.palette.mode === "dark"
                ? "rgba(255, 255, 255, 0.12) transparent"
                : "rgba(0, 0, 0, 0.12) transparent",
          },
          body: {
            transition: "background-color 250ms ease, color 250ms ease, border-color 250ms ease",
            "--shortbox-glass-blur": flavor === "mac" ? "blur(24px)" : "none",
            "--shortbox-glass-blur-sm": flavor === "mac" ? "blur(4px)" : "none",
            "--shortbox-glass-blur-md": flavor === "mac" ? "blur(12px)" : "none",
            "--shortbox-glass-bg": flavor === "mac"
              ? "rgba(255, 255, 255, 0.72)"
              : "var(--mui-palette-background-paper)",
            "--shortbox-glass-bg-drawer": flavor === "mac"
              ? "rgba(255, 255, 255, 0.94)"
              : "var(--mui-palette-background-paper)",
            "--shortbox-body-bg": flavor === "mac"
              ? "#f8f9fa"
              : "var(--mui-palette-background-default)",
            "--shortbox-header-bg": "none",
            "--shortbox-header-bg-color": "rgba(255, 255, 255, 0.96)",
            ...theme.applyStyles("dark", {
              "--shortbox-glass-bg": flavor === "mac"
                ? "rgba(26, 29, 36, 0.78)"
                : "var(--mui-palette-background-paper)",
              "--shortbox-glass-bg-drawer": flavor === "mac"
                ? "rgba(26, 29, 36, 0.94)"
                : "var(--mui-palette-background-paper)",
              "--shortbox-body-bg": flavor === "mac"
                ? "#111318"
                : "var(--mui-palette-background-default)",
              "--shortbox-header-bg": "none",
              "--shortbox-header-bg-color": "rgba(17, 19, 24, 0.94)",
            }),
          },
        // Premium slim scrollbars
        "*::-webkit-scrollbar": {
          width: "8px",
          height: "8px",
        },
        "*::-webkit-scrollbar-track": {
          background: "transparent",
        },
        "*::-webkit-scrollbar-thumb": {
          backgroundColor: "rgba(0, 0, 0, 0.12)",
          borderRadius: "8px",
          transition: "background-color 150ms ease",
          "&:hover": {
            backgroundColor: "rgba(0, 0, 0, 0.22)",
          },
        },
        ...theme.applyStyles("dark", {
          "*::-webkit-scrollbar-thumb": {
            backgroundColor: "rgba(255, 255, 255, 0.12)",
            "&:hover": {
              backgroundColor: "rgba(255, 255, 255, 0.22)",
            },
          },
        }),
        ".data-fade": {
          animation: "dataFadeIn 320ms cubic-bezier(0.22, 1, 0.36, 1)",
          willChange: "opacity, transform",
        },
        "@keyframes dataFadeIn": {
          "0%": { opacity: 0, transform: "translateY(6px)" },
          "100%": { opacity: 1, transform: "translateY(0)" },
        },
        "@media (prefers-reduced-motion: reduce)": {
          ".data-fade": {
            animationDuration: "1ms",
            animationTimingFunction: "linear",
            transform: "none",
          },
        },
      }),
    },
    MuiPaper: {
      styleOverrides: {
        root: ({ theme }) => ({
          transition: "background-color 250ms ease, color 250ms ease, border-color 250ms ease, box-shadow 250ms ease",
          border: flavor === "mac" ? "1px solid" : "none",
          borderColor: theme.palette.mode === "dark" ? "rgba(255, 255, 255, 0.08)" : "rgba(0, 0, 0, 0.06)",
          boxShadow: flavor === "mac"
            ? (theme.palette.mode === "dark" ? "0 4px 20px rgba(0, 0, 0, 0.36)" : "0 4px 20px rgba(0, 0, 0, 0.04)")
            : theme.shadows[1],
        }),
      },
    },
    MuiCard: {
      styleOverrides: {
        root: ({ theme }) => ({
          transition: "background-color 250ms ease, color 250ms ease, border-color 250ms ease, box-shadow 250ms ease",
          "&:not(.shortbox-layout-card):not(.issue-preview-card)": flavor === "mac" ? {
            backgroundColor: "transparent !important",
            boxShadow: "none !important",
            border: "none !important",
            borderRadius: "0 !important",
          } : {
            border: "none",
            boxShadow: theme.shadows[1],
            borderRadius: 12,
            backgroundColor: theme.palette.background.paper,
          },
          "&.issue-preview-card": {
            borderRadius: 16,
            overflow: "hidden",
          },
          "&.shortbox-layout-card": flavor === "mac" ? {
            border: "none",
            boxShadow: "none",
            borderRadius: 0,
          } : {
            border: "none",
            boxShadow: theme.shadows[3],
            borderRadius: 24,
            backgroundColor: theme.palette.background.paper,
          },
        }),
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: ({ theme }) => ({
          backgroundColor: flavor === "mac"
            ? (theme.palette.mode === "dark" ? "rgba(28, 28, 30, 0.75) !important" : "rgba(255, 255, 255, 0.75) !important")
            : theme.palette.background.paper,
          backdropFilter: flavor === "mac" ? "blur(20px)" : "none",
        }),
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: ({ theme }) => ({
          backgroundColor: flavor === "mac"
            ? "var(--shortbox-header-bg-color) !important"
            : (theme.palette.mode === "dark" ? "#211f26 !important" : "#6750a4 !important"),
          backgroundImage: "none !important",
          boxShadow: flavor === "mac"
            ? "0 1px 3px rgba(0, 0, 0, 0.05) !important"
            : "0 2px 6px rgba(0, 0, 0, 0.15) !important",
          transition: "background-color 250ms ease, color 250ms ease, border-color 250ms ease, box-shadow 250ms ease",
          ...theme.applyStyles("dark", {
            boxShadow: flavor === "mac"
              ? "0 1px 3px rgba(0, 0, 0, 0.32) !important"
              : "0 2px 6px rgba(0, 0, 0, 0.35) !important",
          }),
        }),
        colorPrimary: ({ theme }) => ({
          backgroundColor: flavor === "mac"
            ? "transparent !important"
            : (theme.palette.mode === "dark" ? "#211f26 !important" : "#6750a4 !important"),
          backgroundImage: "none !important",
        }),
      },
    },
    MuiButton: {
      defaultProps: {
        disableElevation: flavor === "mac",
      },
      styleOverrides: {
        root: () => ({
          borderRadius: "9999px !important",
          textTransform: "none",
          fontWeight: flavor === "mac" ? 500 : 600,
        }),
      },
    },
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: ({ theme }) => ({
          backgroundColor: flavor === "mac" ? "#f1f3f4" : "transparent",
          padding: flavor === "mac" ? 3 : 0,
          borderRadius: "9999px !important",
          border: flavor === "mac" ? "none" : `1px solid ${theme.palette.divider}`,
          ...theme.applyStyles("dark", {
            backgroundColor: flavor === "mac" ? "rgba(255, 255, 255, 0.06)" : "transparent",
          }),
          gap: flavor === "mac" ? 2 : 0,
        }),
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          border: flavor === "mac" ? "none !important" : undefined,
          borderRadius: flavor === "mac" ? "8px !important" : "999px !important",
          textTransform: "none",
          fontWeight: flavor === "mac" ? 500 : 600,
          padding: flavor === "mac" ? "6px 16px" : undefined,
          color: theme.palette.text.secondary,
          transition: "all 150ms cubic-bezier(0.4, 0, 0.2, 1)",
          "&.Mui-selected, &.Mui-selected.MuiToggleButton-standard, &.Mui-selected.MuiToggleButton-primary": flavor === "mac" ? {
            backgroundColor: theme.palette.mode === "dark" ? "rgba(255, 255, 255, 0.1) !important" : "#ffffff !important",
            color: `${theme.palette.text.primary} !important`,
            boxShadow: "0 1px 3px rgba(0,0,0,0.1), 0 1px 2px rgba(0,0,0,0.06)",
          } : {
            backgroundColor: theme.palette.mode === "dark" ? "#eaddff" : "#6750a4",
            color: theme.palette.mode === "dark" ? "#21005d" : "#ffffff",
            borderColor: theme.palette.mode === "dark" ? "rgba(255, 255, 255, 0.35)" : "rgba(0, 0, 0, 0.22)",
            "&:hover": {
              backgroundColor: theme.palette.mode === "dark" ? "#d0bcff" : "#4f378b",
              color: theme.palette.mode === "dark" ? "#21005d" : "#ffffff",
            },
          },
        }),
      },
    },
    MuiSwitch: {
      styleOverrides: {
        track: ({ theme }) => ({
          backgroundColor: alpha(
            theme.palette.text.secondary,
            theme.palette.mode === "dark" ? 0.35 : 0.42
          ),
          border: `1px solid ${alpha(
            theme.palette.text.secondary,
            theme.palette.mode === "dark" ? 0.55 : 0.28
          )}`,
          opacity: 1,
        }),
        thumb: ({ theme }) => ({
          backgroundColor:
            theme.palette.mode === "dark" ? theme.palette.common.white : theme.palette.background.paper,
        }),
        switchBase: ({ theme }) => ({
          "&.Mui-checked + .MuiSwitch-track": {
            backgroundColor: theme.palette.success.main,
            borderColor: theme.palette.success.dark,
            opacity: 1,
          },
        }),
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          margin: flavor === "mac" ? "2px 8px" : "0px",
          padding: flavor === "mac" ? "6px 12px" : "8px 16px",
          borderRadius: flavor === "mac" ? "8px" : "0px",
          transition: "all 150ms ease",
          "&.Mui-selected": flavor === "mac" ? {
            backgroundColor: `${theme.palette.primary.main} !important`,
            color: `${theme.palette.primary.contrastText} !important`,
            "& .MuiListItemIcon-root": {
              color: `${theme.palette.primary.contrastText} !important`,
            },
            "& .MuiListItemText-primary": {
              color: `${theme.palette.primary.contrastText} !important`,
              fontWeight: "600 !important",
            },
            "& .MuiListItemText-secondary": {
              color: `${theme.palette.primary.contrastText} !important`,
              opacity: "0.7 !important",
            },
          } : {
            backgroundColor: `${alpha(theme.palette.primary.main, 0.08)} !important`,
            borderLeft: `4px solid ${theme.palette.primary.main}`,
            "& .MuiListItemIcon-root": {
              color: `${theme.palette.primary.main} !important`,
            },
            "& .MuiListItemText-primary": {
              color: `${theme.palette.primary.main} !important`,
              fontWeight: "600 !important",
            },
          },
          "&:hover": flavor === "mac" ? {
            backgroundColor: theme.palette.mode === "dark" ? "rgba(255, 255, 255, 0.06)" : "rgba(0, 0, 0, 0.04)",
          } : undefined,
        }),
      },
    },
    MuiInputBase: {
      styleOverrides: {
        root: () => ({
          borderRadius: `${flavor === "mac" ? 12 : 12}px !important`,
        }),
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: "12px !important",
          backgroundColor: flavor === "mac" ? "rgba(0, 0, 0, 0.035)" : "transparent",
          transition: "background-color 150ms ease, box-shadow 150ms ease",
          "& .MuiOutlinedInput-notchedOutline": flavor === "mac" ? {
            borderColor: "rgba(0, 0, 0, 0.08)",
          } : undefined,
          "&:hover .MuiOutlinedInput-notchedOutline": flavor === "mac" ? {
            borderColor: "rgba(0, 0, 0, 0.2)",
          } : undefined,
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": flavor === "mac" ? {
            borderWidth: "1.5px",
            borderColor: theme.palette.primary.main,
          } : undefined,
          ...theme.applyStyles("dark", {
            backgroundColor: flavor === "mac" ? "rgba(255, 255, 255, 0.05)" : "transparent",
            "& .MuiOutlinedInput-notchedOutline": flavor === "mac" ? {
              borderColor: "rgba(255, 255, 255, 0.1)",
            } : undefined,
            "&:hover .MuiOutlinedInput-notchedOutline": flavor === "mac" ? {
              borderColor: "rgba(255, 255, 255, 0.22)",
            } : undefined,
          }),
        }),
      },
    },
    MuiCardHeader: {
      styleOverrides: {
        root: ({ theme }) => ({
          [theme.breakpoints.down("sm")]: {
            paddingLeft: theme.spacing(1),
            paddingRight: theme.spacing(1),
          },
        }),
      },
    },
    MuiCardContent: {
      styleOverrides: {
        root: ({ theme }) => ({
          [theme.breakpoints.down("sm")]: {
            paddingLeft: theme.spacing(1),
            paddingRight: theme.spacing(1),
          },
          "&:last-child": {
            [theme.breakpoints.down("sm")]: {
              paddingBottom: theme.spacing(2),
            },
          },
        }),
      },
    },
    MuiAccordion: {
      defaultProps: {
        disableGutters: true,
      },
      styleOverrides: {
        root: {
          margin: 0,
          "&.Mui-expanded": {
            margin: 0,
          },
          transition: "background-color 250ms ease, border-color 250ms ease",
        },
      },
    },
    MuiAccordionSummary: {
      styleOverrides: {
        root: ({ theme }) => ({
          [theme.breakpoints.down("sm")]: {
            paddingLeft: theme.spacing(1.25),
            paddingRight: theme.spacing(1.25),
            minHeight: 44,
            "&.Mui-expanded": {
              minHeight: 44,
            },
          },
        }),
        content: ({ theme }) => ({
          [theme.breakpoints.down("sm")]: {
            marginTop: theme.spacing(0.75),
            marginBottom: theme.spacing(0.75),
            "&.Mui-expanded": {
              marginTop: theme.spacing(0.75),
              marginBottom: theme.spacing(0.75),
            },
          },
        }),
      },
    },
    MuiAccordionDetails: {
      styleOverrides: {
        root: ({ theme }) => ({
          [theme.breakpoints.down("sm")]: {
            paddingLeft: theme.spacing(1.25),
            paddingRight: theme.spacing(1.25),
          },
        }),
      },
    },
    MuiChip: {
      defaultProps: {
        size: "small",
      },
      styleOverrides: {
        root: ({ ownerState, theme }) => ({
          fontWeight: 600,
          ...chipAccentStyles(theme.palette.mode as AppThemeMode, ownerState.color, ownerState.variant),
        }),
      },
    },
    MuiLink: {
      defaultProps: {
        underline: "always",
        color: "inherit",
      },
      styleOverrides: {
        root: ({ theme }) => ({
          color: getThemeTokens(theme.palette.mode as AppThemeMode, flavor).link,
          textDecoration: "underline",
          textUnderlineOffset: "2px",
        }),
      },
    },
    MuiSnackbarContent: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: (Number(theme.shape.borderRadius) || 12) - 2,
        }),
      },
    },
    MuiSkeleton: {
      defaultProps: {
        animation: "wave",
      },
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: (Number(theme.shape.borderRadius) || 12) - 4,
          backgroundColor: alpha(theme.palette.text.primary, 0.08),
          "&::after": {
            background: `linear-gradient(90deg, transparent, ${alpha(
              theme.palette.common.white,
              theme.palette.mode === "dark" ? 0.16 : 0.42
            )}, transparent)`,
          },
        }),
      },
    },
    MuiCircularProgress: {
      defaultProps: {
        size: 20,
        thickness: 4,
      },
      styleOverrides: {
        root: ({ theme }) => ({
          color: theme.palette.primary.light,
        }),
      },
    },
  },
});
}

export const appTheme = getAppTheme("mac");
