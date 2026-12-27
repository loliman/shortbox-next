"use client";

import React from "react";
import { useRouter } from "next/navigation";
import ClickAwayListener from "@mui/material/ClickAwayListener";
import Backdrop from "@mui/material/Backdrop";
import SpeedDial from "@mui/material/SpeedDial";
import SpeedDialIcon from "@mui/material/SpeedDialIcon";
import SpeedDialAction from "@mui/material/SpeedDialAction";
import AccountBalanceIcon from "@mui/icons-material/AccountBalance";
import BookIcon from "@mui/icons-material/Book";
import ListIcon from "@mui/icons-material/List";
import FileCopyIcon from "@mui/icons-material/FileCopy";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import {
  generateCopyIssueUrl,
  generateCreateIssueUrl,
  HierarchyLevel,
} from "../../lib/routes/hierarchy";
import type { SelectedRoot } from "../../types/domain";
import type { SessionData } from "../../types/session";
import { useMobileBottomOffset } from "./useMobileBottomOffset";

interface AddFabProps {
  session?: SessionData | null;
  onNavigate?: (href: string) => void;
  level?: string;
  selected?: SelectedRoot;
  us?: boolean;
  previewImportActive?: boolean;
}

function AddFabView(props: Readonly<AddFabProps>) {
  const [open, setOpen] = React.useState(false);
  const mobileBottomOffset = useMobileBottomOffset();
  const { session } = props;
  const selected = props.selected ?? { us: Boolean(props.us) };
  const us = Boolean(props.us);

  if (!session) return null;

  const handleClose = () => setOpen(false);
  const handleClick = () => setOpen((prev) => !prev);

  return (
    <>
      <Backdrop
        open={open}
        onClick={handleClose}
        sx={{
          zIndex: (t) => t.zIndex.drawer + 11,
          backgroundColor: "rgba(0, 0, 0, 0.32)",
          backdropFilter: "blur(2px)",
        }}
      />
      <ClickAwayListener onClickAway={handleClose}>
        <SpeedDial
          ariaLabel="Erstellen"
          icon={<SpeedDialIcon />}
          onClick={handleClick}
          open={open}
          sx={{
            position: "fixed",
            bottom: { xs: `calc(16px + ${mobileBottomOffset})`, sm: 64 },
            right: { xs: 16, sm: 24 },
            zIndex: (t) => t.zIndex.drawer + 12,
            "& .MuiSpeedDialAction-staticTooltipLabel": {
              borderRadius: "9999px",
              px: 1.5,
              py: 0.5,
              fontSize: "0.82rem",
              fontWeight: 600,
              whiteSpace: "nowrap",
              backgroundColor: "background.paper",
              color: "text.primary",
              boxShadow: 2,
            },
          }}
        >
          <SpeedDialAction
            key="publisher"
            icon={<AccountBalanceIcon />}
            tooltipOpen
            slotProps={{ tooltip: { title: "Verlag" } }}
            onClick={() => {
              props.onNavigate?.("/create/publisher");
              handleClose();
            }}
          />
          <SpeedDialAction
            key="series"
            icon={<ListIcon />}
            tooltipOpen
            slotProps={{ tooltip: { title: "Serie" } }}
            onClick={() => {
              props.onNavigate?.("/create/series");
              handleClose();
            }}
          />
          <SpeedDialAction
            key="issue"
            icon={<BookIcon />}
            tooltipOpen
            slotProps={{ tooltip: { title: "Ausgabe" } }}
            onClick={() => {
              props.onNavigate?.(generateCreateIssueUrl(props.level, selected, us));
              handleClose();
            }}
          />
          {props.level === HierarchyLevel.ISSUE && selected.issue ? (
            <SpeedDialAction
              key="variant"
              icon={<FileCopyIcon />}
              tooltipOpen
              slotProps={{ tooltip: { title: "Variant" } }}
              onClick={() => {
                const selectedCopy: SelectedRoot = {
                  ...selected,
                  issue: selected.issue
                    ? {
                        ...selected.issue,
                        format: undefined,
                        variant: undefined,
                      }
                    : undefined,
                };

                props.onNavigate?.(generateCopyIssueUrl(selectedCopy, us));
                handleClose();
              }}
            />
          ) : null}

          {props.session?.canAdmin ? (
            <SpeedDialAction
              key="preview-import"
              icon={<UploadFileIcon color={props.previewImportActive ? "secondary" : "inherit"} />}
              tooltipOpen
              slotProps={{
                tooltip: {
                  title: props.previewImportActive
                    ? "Vorschau-Import fortsetzen"
                    : "Vorschau-Import",
                },
              }}
              onClick={() => {
                props.onNavigate?.("/admin/preview-import");
                handleClose();
              }}
            />
          ) : null}
        </SpeedDial>
      </ClickAwayListener>
    </>
  );
}

export default function AddFab(props: Readonly<AddFabProps>) {
  const router = useRouter();

  return (
    <AddFabView
      session={props.session}
      level={props.level}
      selected={props.selected}
      us={props.us}
      previewImportActive={props.previewImportActive}
      onNavigate={(href) => router.push(href)}
    />
  );
}
