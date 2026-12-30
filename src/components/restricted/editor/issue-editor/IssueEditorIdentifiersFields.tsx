import React from "react";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import { FastField } from "formik";
import { TextField } from "../../../generic/FormikTextField";
import AutocompleteBase from "../../../generic/AutocompleteBase";
import { useAutocompleteQuery } from "../../../generic/useAutocompleteQuery";
import { getSeriesLabel } from "../../../../lib/routes/issue-presentation";
import { getSeriesOptionKey } from "../../../generic/autocompleteOptionKeys";
import { getNextStoryParentSeriesSelection } from "../issue-sections/storySeriesSelection";
import type { IssueEditorFormValues, IssueEditorNeighborRef } from "./types";

interface IssueEditorIdentifiersFieldsProps {
  values: IssueEditorFormValues;
  setFieldValue?: (field: string, value: unknown, shouldValidate?: boolean) => void;
}

interface SeriesOption {
  title?: string;
  volume?: number | string;
  startyear?: number | string;
  [key: string]: unknown;
}

const MIN_QUERY_LENGTH = 2;

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function readTextValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

function formatSeriesLabel(option: unknown): string {
  if (typeof option === "string") return option;
  if (!option || typeof option !== "object") return "";
  const series = option as SeriesOption;
  return getSeriesLabel({
    title: series.title ?? "",
    volume: Number(series.volume ?? 0),
    startyear: Number(series.startyear ?? 0),
    publisher: { name: "" },
  });
}

function getSeriesKey(option: unknown): string {
  if (!option || typeof option !== "object") return "";
  const series = option as SeriesOption;
  return `${readTextValue(series.title)}__${readTextValue(series.volume)}`;
}

interface NeighborIssueRowProps {
  fieldPrefix: "prevIssue" | "nextIssue";
  labelPrefix: string;
  neighbor: IssueEditorNeighborRef | null | undefined;
  publisherUs: boolean;
  setFieldValue: (field: string, value: unknown, shouldValidate?: boolean) => void;
}

function NeighborIssueRow({
  fieldPrefix,
  labelPrefix,
  neighbor,
  publisherUs,
  setFieldValue,
}: Readonly<NeighborIssueRowProps>) {
  const series = neighbor?.series;
  const seriesPattern = readTextValue(series?.title);

  const seriesQuery = useAutocompleteQuery<SeriesOption>({
    source: "series",
    variables: {
      pattern: seriesPattern,
      publisher: { name: "*", us: publisherUs },
    },
    searchText: seriesPattern,
    minQueryLength: MIN_QUERY_LENGTH,
    debounceMs: 250,
  });

  const currentSeriesValue =
    seriesQuery.options.find(
      (entry) =>
        normalizeText(entry.title) === normalizeText(series?.title) &&
        normalizeText(readTextValue(entry.volume)) ===
          normalizeText(readTextValue(series?.volume))
    ) ??
    (seriesPattern.trim().length > 0
      ? {
          title: series?.title,
          volume: series?.volume,
          startyear: series?.startyear,
        }
      : null);

  let noOptionsText = "Keine Ergebnisse";
  if (seriesQuery.isBelowMinLength) {
    noOptionsText = `Mindestens ${MIN_QUERY_LENGTH} Zeichen eingeben`;
  } else if (seriesQuery.error) {
    noOptionsText = "Daten aktuell nicht verfügbar";
  }

  return (
    <>
      <Grid size={12}>
        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
          {labelPrefix}
        </Typography>
      </Grid>

      <Grid size={{ xs: 12, md: 6 }}>
        <AutocompleteBase
          id={`${fieldPrefix}.series.title`}
          options={seriesQuery.options}
          value={currentSeriesValue}
          inputValue={seriesPattern}
          label="Serie"
          placeholder={publisherUs ? "US-Serie suchen..." : "Deutsche Serie suchen..."}
          freeSolo
          loading={seriesQuery.loading}
          noOptionsText={noOptionsText}
          onListboxScroll={seriesQuery.onListboxScroll}
          getOptionLabel={(option) => formatSeriesLabel(option)}
          getOptionKey={(option) => getSeriesOptionKey(option)}
          isOptionEqualToValue={(option, value) =>
            normalizeText(getSeriesKey(option)) ===
            normalizeText(typeof value === "string" ? value : getSeriesKey(value))
          }
          onInputChange={(_, inputValue, reason) => {
            if (reason !== "input" && reason !== "clear") return;
            setFieldValue(`${fieldPrefix}.id`, null);
            setFieldValue(`${fieldPrefix}.series.title`, inputValue);
          }}
          onChange={(_, option) => {
            const selectedOption = Array.isArray(option) ? (option[0] ?? null) : option;
            if (!selectedOption) {
              setFieldValue(fieldPrefix, null);
              return;
            }
            const selected =
              typeof selectedOption === "object"
                ? { ...selectedOption, volume: selectedOption.volume ?? 0 }
                : getNextStoryParentSeriesSelection(
                    typeof selectedOption === "string" ? selectedOption : null,
                    Number(series?.volume ?? 1)
                  );
            setFieldValue(`${fieldPrefix}.id`, null);
            setFieldValue(`${fieldPrefix}.series`, selected);
          }}
        />
      </Grid>

      <Grid size={{ xs: 6, sm: 4, md: 3 }}>
        <FastField
          name={`${fieldPrefix}.series.volume`}
          label="Volume"
          type="number"
          component={TextField}
          fullWidth
        />
      </Grid>

      <Grid size={{ xs: 6, sm: 4, md: 3 }}>
        <FastField
          name={`${fieldPrefix}.number`}
          label="Nummer"
          component={TextField}
          fullWidth
        />
      </Grid>
    </>
  );
}

function IssueEditorIdentifiersFields({
  values,
  setFieldValue,
}: Readonly<IssueEditorIdentifiersFieldsProps>) {
  const isDePublisher = values.series.publisher.us !== true;
  const publisherUs = Boolean(values.series.publisher.us);

  return (
    <Grid container spacing={2}>
      {isDePublisher ? (
        <Grid size={{ xs: 12, sm: 6, md: 4 }}>
          <FastField
            name="comicguideid"
            label="Comicguide ID"
            type="number"
            component={TextField}
            fullWidth
          />
        </Grid>
      ) : null}

      <Grid size={{ xs: 12, sm: 6, md: 4 }}>
        <FastField
          name="gcdid"
          label="Comics.org ID (GCD)"
          type="number"
          component={TextField}
          fullWidth
        />
      </Grid>

      {isDePublisher ? (
        <Grid size={{ xs: 12, sm: 6, md: 4 }}>
          <FastField name="isbn" label="ISBN" type="string" component={TextField} fullWidth />
        </Grid>
      ) : null}

      {isDePublisher ? (
        <Grid size={{ xs: 12, sm: 6, md: 4 }}>
          <FastField
            name="productcode"
            label="Panini-Code"
            type="string"
            component={TextField}
            fullWidth
          />
        </Grid>
      ) : null}

      {setFieldValue ? (
        <>
          <NeighborIssueRow
            fieldPrefix="prevIssue"
            labelPrefix="Vorherige Ausgabe (leer = automatisch)"
            neighbor={values.prevIssue}
            publisherUs={publisherUs}
            setFieldValue={setFieldValue}
          />
          <NeighborIssueRow
            fieldPrefix="nextIssue"
            labelPrefix="Nächste Ausgabe (leer = automatisch)"
            neighbor={values.nextIssue}
            publisherUs={publisherUs}
            setFieldValue={setFieldValue}
          />
        </>
      ) : null}

      <Grid size={12}>
        <FastField
          name="addinfo"
          label="Weitere Informationen"
          multiline
          rows={8}
          component={TextField}
          fullWidth
        />
      </Grid>
    </Grid>
  );
}

export default IssueEditorIdentifiersFields;
