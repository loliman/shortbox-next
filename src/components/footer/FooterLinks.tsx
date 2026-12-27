"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import { isMockMode } from "../../app/mockMode";
import { mutationRequest } from "../../lib/client/mutation-request";
import { useThemeModeContext } from "../generic/AppContext";
import { AppLoginIcon, AppLogoutIcon } from "../generic/Icons";
import { usePendingNavigation } from "../generic/usePendingNavigation";
import { useSnackbarBridge } from "../generic/useSnackbarBridge";

const footerButtonSx = { px: 0.75, color: "text.secondary", minWidth: 0 };

type FooterLinksProps = {
  loggedIn?: boolean;
};

export default function FooterLinks(props: Readonly<FooterLinksProps>) {
  const { isPending, push, refresh } = usePendingNavigation();
  const { enqueueSnackbar } = useSnackbarBridge();
  const themeContext = useThemeModeContext();
  const flavor = themeContext?.designFlavor ?? "mac";
  const loggedIn = Boolean(props.loggedIn);

  const handleLogout = async () => {
    if (isPending) return;
    if (isMockMode) {
      enqueueSnackbar?.("Auf Wiedersehen!", { variant: "success" });
      refresh();
      return;
    }

    try {
      const result = await mutationRequest<{ success?: boolean }>({
        url: "/api/auth/logout",
        method: "POST",
      });

      if (!result.success) {
        enqueueSnackbar?.("Logout fehlgeschlagen", { variant: "error" });
        return;
      }

      enqueueSnackbar?.("Auf Wiedersehen!", { variant: "success" });
      refresh();
    } catch (error) {
      const message = error instanceof Error && error.message ? ` [${error.message}]` : "";
      enqueueSnackbar?.("Logout fehlgeschlagen" + message, { variant: "error" });
    }
  };

  return (
    <Box
      component="nav"
      aria-label="Footer"
      sx={{
        color: "text.secondary",
        width: "100%",
      }}
    >
      <Stack
        direction="row"
        spacing={0.5}
        useFlexGap
        flexWrap="wrap"
        alignItems="center"
        justifyContent={{ xs: "center", sm: "flex-end" }}
      >
        <Button
          size="small"
          variant="text"
          color="inherit"
          sx={footerButtonSx}
          href="/about"
        >
          Über
        </Button>
        <Button
          size="small"
          variant="text"
          color="inherit"
          sx={footerButtonSx}
          href="/contact"
        >
          Kontakt
          <Box
            component="span"
            sx={{ display: { xs: "none", sm: "inline" }, ml: 0.5 }}
          >
            / Fehler melden / Unterstützen
          </Box>
        </Button>
        <Button
          size="small"
          variant="text"
          color="inherit"
          sx={footerButtonSx}
          href="/impress"
        >
          Impressum
        </Button>
        <Button
          size="small"
          variant="text"
          color="inherit"
          sx={footerButtonSx}
          href="/privacy"
        >
          Datenschutz
        </Button>
        <Button
          component="a"
          size="small"
          variant="text"
          color="inherit"
          sx={footerButtonSx}
          href="https://github.com/loliman"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub
        </Button>
        {loggedIn ? (
          <Tooltip title="Logout">
            <IconButton
              size="small"
              color="inherit"
              aria-label="Logout"
              disabled={isPending}
              onClick={handleLogout}
              sx={{ color: "text.secondary" }}
            >
              <AppLogoutIcon flavor={flavor} fontSize="small" />
            </IconButton>
          </Tooltip>
        ) : (
          <Tooltip title="Login">
            <IconButton
              size="small"
              color="inherit"
              aria-label="Login"
              disabled={isPending}
              onClick={() => push("/login")}
              sx={{ color: "text.secondary" }}
            >
              <AppLoginIcon flavor={flavor} fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Stack>
    </Box>
  );
}
