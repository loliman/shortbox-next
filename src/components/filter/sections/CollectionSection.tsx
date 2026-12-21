"use client";
import React from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Divider from "@mui/material/Divider";
import { FilterValues } from "../types";
import FilterSwitch from "../FilterSwitch";

interface CollectionSectionProps {
  values: FilterValues;
  us: boolean;
  setFieldValue: (field: string, value: unknown) => void;
}

function CollectionSection({
  values,
  us,
  setFieldValue,
}: Readonly<CollectionSectionProps>) {
  const switchGridSx = {
    display: "grid",
    gap: 1.5,
    gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", md: "1fr 1fr 1fr" },
  } as const;

  const headerSx = {
    fontWeight: 600,
    color: "text.primary",
    letterSpacing: "0.025em",
    mt: 1,
  } as const;

  return (
    <Stack spacing={2.5}>
      {/* 1. Sammlung (Collection) Category */}
      <Stack spacing={1.5}>
        <Typography variant="subtitle2" sx={headerSx}>
          Sammlung
        </Typography>
        <Box sx={switchGridSx}>
          <FilterSwitch
            checked={values.onlyIssuesWithMultipleCollectedVariants}
            label="Mehr als eine Variante gesammelt"
            onToggle={() =>
              setFieldValue(
                "onlyIssuesWithMultipleCollectedVariants",
                !values.onlyIssuesWithMultipleCollectedVariants
              )
            }
          />
          <FilterSwitch
            checked={values.onlyNeededByRules}
            label="Benötigt"
            onToggle={() => setFieldValue("onlyNeededByRules", !values.onlyNeededByRules)}
          />
          <FilterSwitch
            checked={values.onlyIncompleteSeries}
            label="Unvollständige Serien"
            onToggle={() => setFieldValue("onlyIncompleteSeries", !values.onlyIncompleteSeries)}
          />
          <FilterSwitch
            checked={values.onlyUnownedPublisherFirstPrints}
            label="Verlagsinterne Erstausgaben, die ich nicht besitze"
            onToggle={() =>
              setFieldValue(
                "onlyUnownedPublisherFirstPrints",
                !values.onlyUnownedPublisherFirstPrints
              )
            }
          />
        </Box>
      </Stack>

      <Divider />

      {/* 2. Verkaufen (Selling) Category */}
      <Stack spacing={1.5}>
        <Typography variant="subtitle2" sx={headerSx}>
          Verkaufen
        </Typography>
        <Box sx={switchGridSx}>
          {!us && (
            <FilterSwitch
              checked={values.onlyDoubleTripplePublisherCollected}
              label="Doppelt & Dreifach gesammelt (verlagsintern)"
              onToggle={() =>
                setFieldValue(
                  "onlyDoubleTripplePublisherCollected",
                  !values.onlyDoubleTripplePublisherCollected
                )
              }
            />
          )}
          <FilterSwitch
            checked={values.onlySellingList}
            label="Verkaufsliste"
            onToggle={() => setFieldValue("onlySellingList", !values.onlySellingList)}
          />
          <FilterSwitch
            checked={values.onlyNotNeededByRules}
            label="Nicht benötigt"
            onToggle={() => setFieldValue("onlyNotNeededByRules", !values.onlyNotNeededByRules)}
          />
        </Box>
      </Stack>

      <Divider />

      {/* 3. Admin Category */}
      <Stack spacing={1.5}>
        <Typography variant="subtitle2" sx={headerSx}>
          Admin
        </Typography>
        <Box sx={switchGridSx}>
          <FilterSwitch
            checked={values.noComicguideId}
            label="Ohne Comicguide ID"
            onToggle={() => setFieldValue("noComicguideId", !values.noComicguideId)}
          />
          <FilterSwitch
            checked={values.noContent}
            label="Ohne Stories"
            onToggle={() => setFieldValue("noContent", !values.noContent)}
          />
          <FilterSwitch
            checked={values.onlyFirstOfMonthRelease}
            label="Erschienen am 01. des Monats"
            onToggle={() => setFieldValue("onlyFirstOfMonthRelease", !values.onlyFirstOfMonthRelease)}
          />
        </Box>
      </Stack>
    </Stack>
  );
}

export default CollectionSection;
