"use client";

import React from "react";
import Box from "@mui/material/Box";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";
import { useFormikContext } from "formik";
import IssueEditorActions from "./IssueEditorActions";
import IssueEditorIdentifiersFields from "./IssueEditorIdentifiersFields";
import IssueEditorMetadataFields from "./IssueEditorMetadataFields";
import IssueEditorRelations from "./IssueEditorRelations";
import IssueEditorSeriesFields from "./IssueEditorSeriesFields";
import type { IssueEditorFormContentProps, IssueEditorFormValues } from "./types";
import TitleLine from "../../../generic/TitleLine";
import { ContrastSwitch } from "../../../generic/ContrastSwitch";
import FormPageShell from "../../../form-shell/FormPageShell";

type IssueEditorTab = "basis" | "metadata" | "identifiers" | "stories";

function resolveTabForErrorKey(key: string): IssueEditorTab {
  if (key === "title" || key === "series" || key === "number") return "basis";
  if (
    key === "format" ||
    key === "variant" ||
    key === "limitation" ||
    key === "pages" ||
    key === "price" ||
    key === "currency" ||
    key === "releasedate" ||
    key === "copyBatch"
  ) {
    return "metadata";
  }
  if (key === "stories" || key === "bundleItems") return "stories";
  return "identifiers";
}

function IssueEditorFormContent(props: Readonly<IssueEditorFormContentProps>) {
  const {
    values,
    edit,
    showBatchCreate = false,
    isDesktop,
    id,
    session,
    header,
    submitLabel,
    submitAndCopyLabel,
    isSubmitting,
    setFieldValue,
    resetForm,
    onToggleUs,
    onCancel,
    onSubmitMode,
    notice,
    actionNotice,
    actions,
    showHints = true,
    embedded = false,
    lockedFields,
  } = props;

  const [activeTab, setActiveTab] = React.useState<IssueEditorTab>("basis");
  const formik = useFormikContext<IssueEditorFormValues>();
  const errors = React.useMemo(() => formik?.errors ?? {}, [formik?.errors]);
  const touched = React.useMemo(() => formik?.touched ?? {}, [formik?.touched]);
  const submitCount = formik?.submitCount ?? 0;

  const tabHasError = React.useMemo(() => {
    const flags: Record<IssueEditorTab, boolean> = {
      basis: false,
      metadata: false,
      identifiers: false,
      stories: false,
    };
    for (const key of Object.keys(errors)) {
      if (touched[key as keyof typeof touched] || submitCount > 0) {
        flags[resolveTabForErrorKey(key)] = true;
      }
    }
    return flags;
  }, [errors, submitCount, touched]);

  const prevSubmitCountRef = React.useRef(submitCount);
  React.useEffect(() => {
    if (submitCount > prevSubmitCountRef.current) {
      prevSubmitCountRef.current = submitCount;
      const errorKeys = Object.keys(errors);
      if (errorKeys.length > 0 && !tabHasError[activeTab]) {
        setActiveTab(resolveTabForErrorKey(errorKeys[0]));
      }
    } else {
      prevSubmitCountRef.current = submitCount;
    }
  }, [activeTab, errors, submitCount, tabHasError]);

  const focusSx = (theme: { palette: { text: { secondary: string }; primary: { main: string } } }) => ({
    "& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline": {
      borderColor: theme.palette.text.secondary,
    },
    "& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline": {
      borderColor: theme.palette.primary.main,
    },
    "& .MuiOutlinedInput-root.Mui-focused": {
      boxShadow: `0 0 0 3px ${alpha(theme.palette.primary.main, 0.16)}`,
    },
  });

  const storyCount = Array.isArray(values.stories) ? values.stories.length : 0;

  const tabsCard = (
    <Paper
      elevation={0}
      sx={(theme) => ({
        borderRadius: "20px",
        border: "1px solid",
        borderColor: "divider",
        backgroundColor: "background.paper",
        overflow: "hidden",
        ...focusSx(theme),
      })}
    >
      <Box
        sx={{
          borderBottom: 1,
          borderColor: "divider",
          px: { xs: 1, sm: 2, md: 3 },
        }}
      >
        <Tabs
          value={activeTab}
          onChange={(_, next: IssueEditorTab) => setActiveTab(next)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          aria-label="Ausgaben-Editor Bereiche"
          sx={{
            minHeight: 50,
            "& .MuiTab-root": {
              minHeight: 50,
              textTransform: "none",
              fontWeight: 600,
              fontSize: { xs: "0.86rem", sm: "0.94rem" },
              px: { xs: 1.5, sm: 2.25 },
            },
          }}
        >
          <Tab
            value="basis"
            label={
              <TabLabel label="Basisdaten" hasError={tabHasError.basis} />
            }
          />
          <Tab
            value="metadata"
            label={
              <TabLabel label="Metadaten" hasError={tabHasError.metadata} />
            }
          />
          <Tab
            value="identifiers"
            label={
              <TabLabel label="Kennungen & Beschreibung" hasError={tabHasError.identifiers} />
            }
          />
          <Tab
            value="stories"
            label={
              <TabLabel
                label={`Geschichten (${storyCount})`}
                hasError={tabHasError.stories}
              />
            }
          />
        </Tabs>
      </Box>

      <Box sx={{ p: { xs: 2, sm: 3 } }}>
        {activeTab === "basis" && (
          <IssueEditorSeriesFields
            values={values}
            setFieldValue={setFieldValue}
            showHints={showHints}
            edit={edit}
            lockedFields={lockedFields}
          />
        )}
        {activeTab === "metadata" && (
          <IssueEditorMetadataFields
            values={values}
            showBatchCreate={showBatchCreate}
            batchEnabled={Boolean(values.copyBatch.enabled)}
            setFieldValue={setFieldValue}
            lockedFields={lockedFields}
          />
        )}
        {activeTab === "identifiers" && (
          <IssueEditorIdentifiersFields values={values} setFieldValue={setFieldValue} />
        )}
        {activeTab === "stories" && (
          <IssueEditorRelations
            values={values}
            isDesktop={isDesktop}
            session={session}
            setFieldValue={setFieldValue}
            showHints={showHints}
            lockedFields={lockedFields}
          />
        )}
      </Box>
    </Paper>
  );

  if (embedded) {
    return (
      <Stack spacing={2}>
        {notice}
        {actionNotice}
        {tabsCard}
      </Stack>
    );
  }

  return (
    <FormPageShell
      title={<TitleLine title={header} id={id} session={session} />}
      busy={isSubmitting}
      headerAction={
        <FormControlLabel
          sx={{ m: 0 }}
          control={
            <Tooltip title={(values.series.publisher.us ? "US" : "Deutsche") + " Ausgabe"}>
              <ContrastSwitch
                disabled={edit}
                checked={values.series.publisher.us}
                onChange={() => {
                  onToggleUs();
                  resetForm();
                }}
                color="secondary"
              />
            </Tooltip>
          }
          label="US"
        />
      }
      notice={notice}
      actions={
        <Stack spacing={1.5}>
          {actionNotice}
          {actions || (
            <IssueEditorActions
              isSubmitting={isSubmitting}
              submitLabel={submitLabel ?? "Speichern"}
              submitAndCopyLabel={submitAndCopyLabel ?? "Speichern und kopieren"}
              resetForm={resetForm}
              onCancel={onCancel ?? (() => {})}
              onSubmitMode={onSubmitMode ?? (() => {})}
            />
          )}
        </Stack>
      }
    >
      {tabsCard}
    </FormPageShell>
  );
}

function TabLabel({ label, hasError }: Readonly<{ label: string; hasError: boolean }>) {
  return (
    <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
      <span>{label}</span>
      {hasError ? (
        <Box
          component="span"
          aria-label="Fehler in diesem Bereich"
          sx={{
            width: 8,
            height: 8,
            borderRadius: "999px",
            bgcolor: "error.main",
            flexShrink: 0,
          }}
        />
      ) : null}
    </Box>
  );
}

export default IssueEditorFormContent;
