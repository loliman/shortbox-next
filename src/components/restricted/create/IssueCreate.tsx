"use client";

import React from "react";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import IssueEditor from "../editor/IssueEditor";
import { buildIssueCreateDefaultValues } from "../editor/issue-editor/defaultValues";
import { useSnackbarBridge } from "../../generic/useSnackbarBridge";
import type { SessionData } from "../../../types/session";
import { useInitialResponsiveGuess } from "../../../app/responsiveGuessContext";
import type { LayoutRouteData, RouteQuery } from "../../../types/route-ui";
import type { SelectedRoot } from "../../../types/domain";

interface IssueCreateProps {
  selected: SelectedRoot;
  level: LayoutRouteData["level"];
  us: boolean;
  query?: RouteQuery | null;
  initialFilterCount?: number | null;
  session?: SessionData | null;
}

function IssueCreate(props: Readonly<IssueCreateProps>) {
  const theme = useTheme();
  const initialGuess = useInitialResponsiveGuess();
  const isDesktop = useMediaQuery(theme.breakpoints.up("lg"), {
    defaultMatches: initialGuess?.isDesktop ?? true,
  });
  const snackbarBridge = useSnackbarBridge();
  const defaultValues = React.useMemo(
    () =>
      buildIssueCreateDefaultValues(
        props.selected as unknown as Record<string, unknown>,
        props.level
      ),
    [props.level, props.selected]
  );

  return (
    <IssueEditor
      defaultValues={defaultValues}
      session={props.session}
      isDesktop={isDesktop}
      selected={props.selected}
      enqueueSnackbar={snackbarBridge.enqueueSnackbar}
    />
  );
}

export default IssueCreate;
