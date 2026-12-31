import React from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import IconButton from "@mui/material/IconButton";
import Accordion from "@mui/material/Accordion";
import AccordionSummary from "@mui/material/AccordionSummary";
import AccordionDetails from "@mui/material/AccordionDetails";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import RemoveContainsButton from "./RemoveContainsButton";
import type { ContainsProps, FieldItem } from "./types";
import { IssueReferenceInline } from "../../../generic/IssueNumberInline";
import { editorSurfaceSx } from "../editorLayout";
import { getSeriesLabel } from "../../../../lib/routes/issue-presentation";

type StorySeriesLike = { title?: string };
type StoryParentLike = {
  title?: string;
  issue?: { number?: string | number; legacy_number?: string; series?: StorySeriesLike };
};

interface ContainsItemProps extends ContainsProps {
  item: FieldItem;
  index: number;
  fields: React.ReactElement;
  type: "stories";
  expanded?: boolean;
}

const ContainsItem = React.memo(
  function ContainsItem(props: Readonly<ContainsItemProps>) {
    const childCount = Array.isArray(props.item.children) ? props.item.children.length : 0;
    const isDisabled = Boolean(props.disabled) || childCount > 0;
    const isExpanded = Boolean(props.expanded);
    const parent = readStoryParent(props.item.parent);

    const itemTitle = normalizeDisplayStoryTitle(props.item.title);
    const parentTitle = itemTitle ? undefined : normalizeDisplayStoryTitle(parent.title);
    const storyTitle = itemTitle || parentTitle || "";
    const storyTitleLabel = storyTitle === "" ? "Story" : storyTitle;

    const addinfoText = buildAddinfoText(props.item);

    const itemCount = Array.isArray(props.items) ? props.items.length : 0;
    const isFirst = props.index === 0;
    const isLast = props.index === itemCount - 1;

    return (
      <Accordion
        disableGutters
        expanded={isExpanded}
        data-story-card="true"
        data-story-index={props.index}
        onChange={() => props.onStoryToggle?.(props.index)}
        sx={(theme) => ({
          ...editorSurfaceSx(theme),
          borderRadius: "12px !important",
          width: "auto",
          maxWidth: "100%",
          mb: isLast ? 0 : 1,
          overflow: "hidden",
          transition: "box-shadow 180ms ease, transform 180ms ease, border-color 180ms ease",
          "&:before": { display: "none" },
          "& .MuiAccordionSummary-root": {
            backgroundColor: "transparent",
          },
          "& .MuiAccordionDetails-root": {
            backgroundColor: "transparent",
          },
        })}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
          props.onStoryDragOver?.(props.index);
        }}
        onDrop={(event) => {
          event.preventDefault();
          const raw = event.dataTransfer.getData("text/plain");
          const fromIndex = Number(raw);
          if (Number.isInteger(fromIndex)) {
            props.onStoryReorder?.(fromIndex, props.index);
          }
          props.onStoryDragEnd?.();
        }}
      >
        <AccordionSummary
          expandIcon={<ExpandMoreIcon />}
          sx={{
            py: 1.25,
            minHeight: 0,
            "&.Mui-expanded": {
              minHeight: 0,
            },
            "& .MuiAccordionSummary-content": {
              width: "100%",
              margin: 0,
              "&.Mui-expanded": {
                margin: 0,
              },
            },
            "& .MuiAccordionSummary-expandIconWrapper": {
              margin: 0,
              alignSelf: "center",
            },
          }}
        >
          <Box sx={{ width: "100%", pr: 0.5 }}>
            <Box
              sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}
            >
              <Box sx={{ display: "flex", alignItems: "center", minWidth: 0, flexGrow: 1 }}>
                <IconButton
                  component="span"
                  size="small"
                  title="Reihenfolge ändern"
                  draggable
                  onClick={(event) => event.stopPropagation()}
                  onDragStart={(event) => {
                    event.stopPropagation();
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", String(props.index));
                    props.onStoryDragStart?.(props.index);
                  }}
                  onDragEnd={() => {
                    props.onStoryDragEnd?.();
                  }}
                  sx={{ mr: 0.25, cursor: "grab" }}
                >
                  <DragIndicatorIcon fontSize="small" />
                </IconButton>
                <Box sx={{ minWidth: 0 }}>
                  <Typography
                    variant="overline"
                    sx={{
                      fontWeight: 500,
                      fontSize: "0.7rem",
                      lineHeight: 1.5,
                      textTransform: "uppercase",
                      letterSpacing: "0.14em",
                      color: "text.secondary",
                    }}
                  >
                    {storyTitleLabel}
                  </Typography>

                  <Typography
                    variant="subtitle1"
                    component="div"
                    sx={{
                      fontSize: "1rem",
                      lineHeight: 1.5,
                      fontWeight: 700,
                      color: "text.primary",
                    }}
                  >
                    <IssueReferenceInline
                      seriesLabel={getSeriesLabel(parent.issue?.series)}
                      number={parent.issue?.number}
                      legacy_number={parent.issue?.legacy_number}
                    />

                    {addinfoText === "" ? null : (
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ mt: 0.25 }}
                      >
                        {addinfoText}
                      </Typography>
                    )}
                  </Typography>
                </Box>
              </Box>
              <Box
                onClick={(event) => event.stopPropagation()}
                sx={{ display: "flex", alignItems: "center", gap: 0.25, flexShrink: 0 }}
              >
                {props.onStoryReorder && itemCount > 1 ? (
                  <>
                    <IconButton
                      component="span"
                      size="small"
                      aria-label="Nach oben"
                      disabled={isDisabled || isFirst}
                      onClick={() => props.onStoryReorder?.(props.index, props.index - 1)}
                    >
                      <ArrowUpwardIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                      component="span"
                      size="small"
                      aria-label="Nach unten"
                      disabled={isDisabled || isLast}
                      onClick={() => props.onStoryReorder?.(props.index, props.index + 1)}
                    >
                      <ArrowDownwardIcon fontSize="small" />
                    </IconButton>
                  </>
                ) : null}
                <RemoveContainsButton {...props} disabled={isDisabled} />
              </Box>
            </Box>
          </Box>
        </AccordionSummary>

        <AccordionDetails sx={{ pr: 2, pb: 2, pt: 1.25, pl: 6 }}>
          <Box>
            {React.cloneElement(props.fields as React.ReactElement<Record<string, unknown>>, {
              ...props,
              disabled: isDisabled,
            })}
          </Box>
        </AccordionDetails>
      </Accordion>
    );
  },
  (prevProps, nextProps) =>
    prevProps.item === nextProps.item &&
    (prevProps.items || []).length === (nextProps.items || []).length &&
    prevProps.index === nextProps.index &&
    prevProps.expanded === nextProps.expanded &&
    prevProps.disabled === nextProps.disabled &&
    prevProps.us === nextProps.us &&
    prevProps.dragOverStoryIndex === nextProps.dragOverStoryIndex &&
    prevProps.draggedStoryIndex === nextProps.draggedStoryIndex
);

function normalizeDisplayStoryTitle(value: string | null | undefined): string {
  const normalized = value?.trim() || "";
  return normalized === "Untitled" ? "" : normalized;
}

function buildAddinfoText(item: unknown): string {
  let addinfoText = "";
  const part =
    typeof (item as { part?: unknown } | null)?.part === "string"
      ? (item as { part: string }).part
      : "";
  const addinfo =
    typeof (item as { addinfo?: unknown } | null)?.addinfo === "string"
      ? (item as { addinfo: string }).addinfo
      : "";
  if (part && !part.includes("/x")) {
    addinfoText += "Teil " + part.replace("/", " von ");
  }
  if (addinfoText !== "" && addinfo) {
    addinfoText += ", ";
  }
  if (addinfo) {
    addinfoText += addinfo;
  }
  return addinfoText;
}

function readStoryParent(value: unknown): StoryParentLike {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as StoryParentLike;
}

export default ContainsItem;
