"use client";

import { useRouter } from "next/navigation";
import { PublisherSchema } from "../../../util/yupSchema";
import { FastField, Form, Formik } from "formik";
import { TextField } from "../../generic/FormikTextField";
import React from "react";
import { generateLabel, generateSeoUrl } from "../../../lib/routes/hierarchy";
import Button from "@mui/material/Button";
import { stripItem } from "../../../util/util";
import Box from "@mui/material/Box";
import FormControlLabel from "@mui/material/FormControlLabel";
import Tooltip from "@mui/material/Tooltip";
import { ContrastSwitch } from "../../generic/ContrastSwitch";
import TitleLine from "../../generic/TitleLine";
import Stack from "@mui/material/Stack";
import { mutationRequest } from "../../../lib/client/mutation-request";
import FormPageShell from "../../form-shell/FormPageShell";
import FormSection from "../../form-shell/FormSection";
import type { SelectedRoot } from "../../../types/domain";

const editorFieldSx = { width: "100%" } as const;
const editorTextAreaSx = { width: "100%" } as const;

interface PublisherFormValues {
  name: string;
  startyear: number;
  endyear: number;
  addinfo: string;
  us: boolean;
}

interface PublisherEditorProps {
  defaultValues?: PublisherFormValues;
  edit?: boolean;
  id?: string | number;
  session?: unknown;
  isDesktop?: boolean;
  enqueueSnackbar: (
    message: string,
    options?: { variant?: "success" | "error" | "warning" | "info" }
  ) => void;
  [key: string]: unknown;
}

type PublisherMutationResult = {
  us?: boolean;
  [key: string]: unknown;
};

function createInitialPublisherValues(defaultValues?: PublisherFormValues): PublisherFormValues {
  return {
    name: readTextValue(defaultValues?.name),
    startyear: Number(defaultValues?.startyear ?? 1900),
    endyear: Number(defaultValues?.endyear ?? 1900),
    addinfo: readTextValue(defaultValues?.addinfo),
    us: Boolean(defaultValues?.us),
  };
}

function PublisherEditorView(props: Readonly<PublisherEditorProps>) {
  const router = useRouter();
  const { enqueueSnackbar, edit = false } = props;

  const [defaultValues, setDefaultValues] = React.useState<PublisherFormValues>(() =>
    createInitialPublisherValues(props.defaultValues)
  );

  const publisherLabel = generateLabel({
    publisher: defaultValues as unknown as SelectedRoot["publisher"],
    us: defaultValues.us,
  });
  const header = edit ? publisherLabel + " bearbeiten" : "Verlag erstellen";
  const submitLabel = edit ? "Speichern" : "Erstellen";
  const successMessage = edit ? " erfolgreich gespeichert" : " erfolgreich erstellt";
  const errorMessage = edit
    ? publisherLabel + " konnte nicht gespeichert werden"
    : "Verlag konnte nicht erstellt werden";

  const toggleUs = React.useCallback(() => {
    setDefaultValues((prevState) => ({
      ...prevState,
      us: !prevState.us,
    }));
  }, []);

  return (
    <Formik
      initialValues={defaultValues}
      enableReinitialize
      validationSchema={PublisherSchema}
      onSubmit={async (values, actions) => {
        actions.setSubmitting(true);

        try {
          const variables: Record<string, unknown> = {};
          variables.item = stripItem(values);
          if (edit) variables.old = stripItem(defaultValues);

          const result = await mutationRequest<{ item?: PublisherMutationResult }>({
            url: "/api/publishers",
            method: edit ? "PATCH" : "POST",
            body: variables,
          });

          const nextItem = result.item;
          if (!nextItem) throw new Error("Publisher konnte nicht gespeichert werden");

          const nextUs = Boolean(nextItem.us);
          const nextSelection: SelectedRoot = {
            publisher: nextItem as unknown as SelectedRoot["publisher"],
            us: nextUs,
          };
          enqueueSnackbar(generateLabel(nextSelection) + successMessage, {
            variant: "success",
          });
          router.push(
            generateSeoUrl(nextSelection, nextUs)
          );
        } catch (error) {
          const message = error instanceof Error && error.message ? ` [${error.message}]` : "";
          enqueueSnackbar(errorMessage + message, { variant: "error" });
        } finally {
          actions.setSubmitting(false);
        }
      }}
    >
      {({ values, resetForm, submitForm, isSubmitting }) => (
        <Form style={{ minHeight: "100%", display: "flex", flexDirection: "column" }}>
          <FormPageShell
            title={<TitleLine title={header} id={props.id} session={props.session} />}
            busy={isSubmitting}
            headerAction={
              <FormControlLabel
                sx={{ m: 0 }}
                control={
                  <Tooltip title={(values.us ? "US" : "Deutscher") + " Verlag"}>
                    <ContrastSwitch
                      disabled={edit}
                      checked={values.us}
                      onChange={() => {
                        toggleUs();
                        resetForm();
                      }}
                      color="secondary"
                    />
                  </Tooltip>
                }
                label="US"
              />
            }
            actions={
              <Stack
                direction={{ xs: "column", md: "row" }}
                spacing={1.5}
                justifyContent="space-between"
                alignItems={{ xs: "stretch", md: "center" }}
              >
                <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                  <Button
                    disabled={isSubmitting}
                    onClick={() => resetForm()}
                    variant="text"
                    color="inherit"
                  >
                    Zurücksetzen
                  </Button>

                  <Button
                    disabled={isSubmitting}
                    onClick={() => router.back()}
                    variant="text"
                    color="inherit"
                    sx={{
                      bgcolor: "action.hover",
                      px: 2.5,
                      "&:hover": { bgcolor: "action.selected" },
                    }}
                  >
                    Abbrechen
                  </Button>
                </Box>

                <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", justifyContent: "flex-end" }}>
                  <Button
                    disabled={isSubmitting}
                    onClick={submitForm}
                    variant="contained"
                    color="primary"
                  >
                    {submitLabel}
                  </Button>
                </Box>
              </Stack>
            }
          >
            <FormSection title="Basisdaten">
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
                  gap: 2,
                }}
              >
                <Box sx={{ gridColumn: "1 / -1" }}>
                  <FastField name="name" label="Name" component={TextField} sx={editorFieldSx} />
                </Box>

                <FastField
                  name="startyear"
                  label="Startjahr"
                  type="number"
                  component={TextField}
                  sx={editorFieldSx}
                />

                <FastField
                  name="endyear"
                  label="Endjahr"
                  type="number"
                  component={TextField}
                  sx={editorFieldSx}
                />
              </Box>
            </FormSection>

            <FormSection title="Beschreibung">
              <FastField
                name="addinfo"
                label="Weitere Informationen"
                multiline
                rows={10}
                component={TextField}
                sx={editorTextAreaSx}
              />
            </FormSection>
          </FormPageShell>
        </Form>
      )}
    </Formik>
  );
}

export default function PublisherEditor(props: Readonly<PublisherEditorProps>) {
  return <PublisherEditorView {...props} />;
}

function readTextValue(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value).trim();
  return "";
}
