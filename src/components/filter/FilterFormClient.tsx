"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Stack from "@mui/material/Stack";
import Box from "@mui/material/Box";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Paper from "@mui/material/Paper";
import Accordion from "@mui/material/Accordion";
import AccordionSummary from "@mui/material/AccordionSummary";
import AccordionDetails from "@mui/material/AccordionDetails";
import Typography from "@mui/material/Typography";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { Form, Formik } from "formik";
import FormActions from "./FormActions";
import { createDefaultFilterValues } from "./defaults";
import { serializeFilterValues } from "./serialize";
import ContainsSection from "./sections/ContainsSection";
import ContributorsSection from "./sections/ContributorsSection";
import DetailsSection from "./sections/DetailsSection";
import CollectionSection from "./sections/CollectionSection";
import type { FilterPageProps, FilterValues } from "./types";
import { buildRouteHref } from "../generic/routeHref";
import StickyActionBar from "../form-shell/StickyActionBar";
import { usePendingNavigation } from "../generic/usePendingNavigation";

type FilterFormClientProps = Pick<FilterPageProps, "us" | "query" | "selected" | "hasSession"> & {
  initialValues: FilterValues;
  targetPath: string;
};

const SECTIONS = [
  { id: "appearance", label: "Erscheinung" },
  { id: "content", label: "Inhalt" },
  { id: "contributors", label: "Mitwirkende" },
  { id: "collection", label: "Sammlung", requireSession: true },
] as const;

export default function FilterFormClient(props: Readonly<FilterFormClientProps>) {
  const router = useRouter();
  const { isPending, push } = usePendingNavigation();
  const { us, hasSession } = props;
  const query = props.query as { filter?: string; from?: string } | null | undefined;

  const [activeSection, setActiveSection] = useState<string>("appearance");
  const [expandedAccordion, setExpandedAccordion] = useState<string | false>("appearance");

  const handleAccordionChange = (panel: string) => (_event: React.SyntheticEvent, isExpanded: boolean) => {
    setExpandedAccordion(isExpanded ? panel : false);
  };

  const visibleSections = SECTIONS.filter((s) => !("requireSession" in s) || hasSession);

  return (
    <Formik
      enableReinitialize
      initialValues={props.initialValues}
      onSubmit={async (values: FilterValues, actions) => {
        actions.setSubmitting(true);

        const payload = serializeFilterValues(values, us);
        push(
          buildRouteHref(props.targetPath || `/${us ? "us" : "de"}`, query, {
            filter: payload ? JSON.stringify(payload) : null,
            from: null,
            tab: null,
          })
        );

        actions.setSubmitting(false);
      }}
    >
      {({ values, resetForm, submitForm, isSubmitting, setFieldValue }) => (
        <Form style={{ minHeight: "100%", display: "flex", flexDirection: "column" }}>
          {/* Desktop Layout: Top Tabs + main panel */}
          <Box
            sx={{
              display: { xs: "none", md: "block" },
              width: "100%",
              flex: 1,
            }}
          >
            <Paper
              elevation={0}
              sx={{
                borderRadius: "20px",
                border: "1px solid",
                borderColor: "divider",
                backgroundColor: "background.paper",
                overflow: "hidden",
              }}
            >
              <Box
                sx={{
                  borderBottom: 1,
                  borderColor: "divider",
                  px: { md: 2, lg: 3 },
                }}
              >
                <Tabs
                  value={activeSection}
                  onChange={(_, nextSection: string) => setActiveSection(nextSection)}
                  aria-label="Filter-Bereiche"
                  sx={{
                    minHeight: 52,
                    "& .MuiTab-root": {
                      minHeight: 52,
                      textTransform: "none",
                      fontWeight: 600,
                      fontSize: "0.95rem",
                      px: 2.5,
                    },
                  }}
                >
                  {visibleSections.map((sec) => (
                    <Tab key={sec.id} value={sec.id} label={sec.label} />
                  ))}
                </Tabs>
              </Box>

              <Box sx={{ p: { md: 3 } }}>
                <Stack spacing={3}>
                  {activeSection === "appearance" && (
                    <DetailsSection values={values} us={us} setFieldValue={setFieldValue} />
                  )}
                  {activeSection === "content" && (
                    <ContainsSection values={values} us={us} setFieldValue={setFieldValue} />
                  )}
                  {activeSection === "contributors" && (
                    <ContributorsSection values={values} us={us} setFieldValue={setFieldValue} />
                  )}
                  {activeSection === "collection" && (
                    <CollectionSection values={values} us={us} setFieldValue={setFieldValue} />
                  )}
                </Stack>
              </Box>
            </Paper>
          </Box>

          {/* Mobile Layout: Accordions */}
          <Box sx={{ display: { xs: "block", md: "none" } }}>
            <Stack spacing={1.5}>
              {visibleSections.map((sec) => (
                <Accordion
                  key={sec.id}
                  expanded={expandedAccordion === sec.id}
                  onChange={handleAccordionChange(sec.id)}
                  elevation={0}
                  sx={{
                    borderRadius: "20px !important",
                    border: "1px solid",
                    borderColor: "divider",
                    backgroundColor: "background.paper",
                    overflow: "hidden",
                    "&:before": { display: "none" },
                  }}
                >
                  <AccordionSummary
                    expandIcon={<ExpandMoreIcon />}
                    sx={{ px: 2, py: 0.5 }}
                  >
                    <Typography fontWeight={700}>{sec.label}</Typography>
                  </AccordionSummary>
                  <AccordionDetails sx={{ px: 2, pb: 2, pt: 0 }}>
                    {sec.id === "appearance" && (
                      <DetailsSection values={values} us={us} setFieldValue={setFieldValue} />
                    )}
                    {sec.id === "content" && (
                      <ContainsSection values={values} us={us} setFieldValue={setFieldValue} />
                    )}
                    {sec.id === "contributors" && (
                      <ContributorsSection values={values} us={us} setFieldValue={setFieldValue} />
                    )}
                    {sec.id === "collection" && (
                      <CollectionSection values={values} us={us} setFieldValue={setFieldValue} />
                    )}
                  </AccordionDetails>
                </Accordion>
              ))}
            </Stack>
          </Box>

          <Box sx={{ position: "sticky", bottom: { xs: 68, sm: 16 }, zIndex: 1200, mt: 3 }}>
            <StickyActionBar>
              <FormActions
                isSubmitting={isSubmitting || isPending}
                onReset={() => resetForm({ values: createDefaultFilterValues() })}
                onCancel={() => {
                  if (isPending) return;
                  router.back();
                }}
                onSubmit={() => submitForm()}
              />
            </StickyActionBar>
          </Box>
        </Form>
      )}
    </Formik>
  );
}
