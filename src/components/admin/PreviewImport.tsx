"use client";

import React from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import ClearIcon from "@mui/icons-material/Clear";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import SearchIcon from "@mui/icons-material/Search";
import { useRouter } from "next/navigation";
import { mutationRequest } from "../../lib/client/mutation-request";
import { useSnackbarBridge } from "../generic/useSnackbarBridge";
import FormPageShell from "../form-shell/FormPageShell";
import AdminSelectionBar from "./shared/AdminSelectionBar";
import ConfirmDialog from "./shared/ConfirmDialog";
import { AdminEmptyState } from "./shared/AdminStates";
import { DraftEditDialog } from "./DraftEditDialog";
import type {
  ActivePreviewImportQueue,
  StagedPreviewDraft,
  StagedPreviewImport,
} from "../../types/preview-import";
import type { IssueEditorFormValues } from "../restricted/editor/issue-editor/types";
import type { SessionData } from "../../types/session";

type StatusFilter = "ALL" | "READY" | "NEW_SERIES" | "DUPLICATE" | "COMMITTED";

interface PreviewImportProps {
  initialQueue?: ActivePreviewImportQueue | null;
  stagedImport?: StagedPreviewImport | null;
  session?: SessionData | null;
}

function formatGermanDate(value?: string | null): string {
  if (!value) return "Unbekannt";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (match) {
    if (value.trim() === "1900-01-01") return "Unbekannt";
    return `${match[3]}.${match[2]}.${match[1]}`;
  }
  return value;
}

function formatGermanPrice(value?: string | number | null): string {
  if (value === null || value === undefined || value === "") return "";
  const num = Number(String(value).replace(",", "."));
  if (!Number.isFinite(num) || num <= 0) return "";
  return `${num.toFixed(2).replace(".", ",")} €`;
}

export default function PreviewImport(props: Readonly<PreviewImportProps>) {
  const router = useRouter();
  const snackbar = useSnackbarBridge();

  const [staged, setStaged] = React.useState<StagedPreviewImport | null>(props.stagedImport ?? null);
  const [loading, setLoading] = React.useState(false);
  const [committing, setCommitting] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<"inScope" | "outOfScope">("inScope");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [editingDraft, setEditingDraft] = React.useState<StagedPreviewDraft | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = React.useState(false);
  const [uploadFile, setUploadFile] = React.useState<File | null>(null);

  React.useEffect(() => {
    setStaged(props.stagedImport ?? null);
  }, [props.stagedImport]);

  const onTriggerCheck = async (force: boolean = false) => {
    setLoading(true);
    try {
      const data = await mutationRequest<{
        action?: string;
        message?: string;
        staged?: StagedPreviewImport;
      }>({
        url: "/api/admin-preview-import",
        method: "POST",
        body: { action: "trigger-check", force },
      });

      snackbar.enqueueSnackbar(data.message || "Prüfung abgeschlossen.", {
        variant: data.action === "STAGED_NEW_PREVIEW" ? "success" : "info",
      });
      if (data.staged) {
        setStaged(data.staged);
      }
      router.refresh();
    } catch (err) {
      snackbar.enqueueSnackbar(err instanceof Error ? err.message : "Prüfung fehlgeschlagen.", {
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const onCommitBatch = async () => {
    if (!staged) return;
    setCommitting(true);
    try {
      const approvedDraftIds = staged.drafts
        .filter((d) => d.selected && d.status !== "COMMITTED")
        .map((d) => d.id);
      if (approvedDraftIds.length === 0) {
        snackbar.enqueueSnackbar("Bitte mindestens eine Ausgabe zum Import auswählen.", {
          variant: "warning",
        });
        setCommitting(false);
        return;
      }

      const data = await mutationRequest<{
        committedCount?: number;
        skippedCount?: number;
        staged?: StagedPreviewImport;
      }>({
        url: "/api/admin-preview-import",
        method: "POST",
        body: {
          action: "commit",
          approvedDraftIds,
        },
      });

      snackbar.enqueueSnackbar(
        `${data.committedCount ?? 0} Ausgaben erfolgreich importiert.`,
        { variant: "success" }
      );
      if (data.staged) {
        setStaged(data.staged);
      }
      router.refresh();
    } catch (err) {
      snackbar.enqueueSnackbar(err instanceof Error ? err.message : "Import fehlgeschlagen.", {
        variant: "error",
      });
    } finally {
      setCommitting(false);
    }
  };

  const onCompleteOrDiscard = async (mode: "complete" | "discard") => {
    setConfirmDiscardOpen(false);
    setLoading(true);
    try {
      await mutationRequest<{ success?: boolean }>({
        url: "/api/admin-preview-import",
        method: "POST",
        body: { action: mode },
      });
      setStaged(null);
      snackbar.enqueueSnackbar(
        mode === "complete" ? "Vorschau-Review abgeschlossen." : "Import-Vorschau verworfen.",
        { variant: mode === "complete" ? "success" : "info" }
      );
      router.refresh();
    } catch (err) {
      snackbar.enqueueSnackbar(
        err instanceof Error
          ? err.message
          : mode === "complete"
          ? "Abschließen fehlgeschlagen."
          : "Verwerfen fehlgeschlagen.",
        { variant: "error" }
      );
    } finally {
      setLoading(false);
    }
  };

  const onToggleDraft = async (draftId: string) => {
    if (!staged) return;
    const target = staged.drafts.find((d) => d.id === draftId);
    const nextSelected = target ? !target.selected : true;

    setStaged((prev) =>
      prev
        ? {
            ...prev,
            drafts: prev.drafts.map((d) =>
              d.id === draftId ? { ...d, selected: nextSelected } : d
            ),
          }
        : prev
    );

    try {
      await mutationRequest({
        url: "/api/admin-preview-import",
        method: "POST",
        body: { action: "toggle-draft", draftId, selected: nextSelected },
      });
    } catch {
      setStaged((prev) =>
        prev
          ? {
              ...prev,
              drafts: prev.drafts.map((d) =>
                d.id === draftId ? { ...d, selected: !nextSelected } : d
              ),
            }
          : prev
      );
      snackbar.enqueueSnackbar("Auswahl konnte nicht gespeichert werden.", { variant: "error" });
    }
  };

  const inScopeDrafts = React.useMemo(
    () => staged?.drafts.filter((d) => d.inScope) ?? [],
    [staged?.drafts]
  );
  const outOfScopeDrafts = React.useMemo(
    () => staged?.drafts.filter((d) => !d.inScope) ?? [],
    [staged?.drafts]
  );
  const tabDrafts = activeTab === "inScope" ? inScopeDrafts : outOfScopeDrafts;

  const tabCounts = React.useMemo(() => {
    let committed = 0;
    let ready = 0;
    let newSeries = 0;
    let duplicate = 0;

    for (const d of tabDrafts) {
      if (d.status === "COMMITTED") committed += 1;
      else if (d.status === "READY") ready += 1;
      else if (d.status === "NEW_SERIES") newSeries += 1;
      else if (d.status === "DUPLICATE") duplicate += 1;
    }

    return {
      all: tabDrafts.length,
      committed,
      ready,
      newSeries,
      duplicate,
    };
  }, [tabDrafts]);

  const filteredDrafts = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tabDrafts.filter((d) => {
      if (statusFilter !== "ALL" && d.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        d.issue.title,
        d.series.title,
        d.series.publisherName,
        d.issue.number,
        d.issue.variant,
        d.issueCode,
        d.issue.storiesSummary,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [searchQuery, statusFilter, tabDrafts]);

  const selectableDrafts = React.useMemo(
    () => filteredDrafts.filter((d) => d.status !== "COMMITTED" && d.status !== "DUPLICATE"),
    [filteredDrafts]
  );

  const onSelectAllVisible = async (select: boolean) => {
    if (!staged || selectableDrafts.length === 0) return;
    const selectableIds = selectableDrafts.map((d) => d.id);
    const selectableIdSet = new Set(selectableIds);

    setStaged((prev) =>
      prev
        ? {
            ...prev,
            drafts: prev.drafts.map((d) =>
              selectableIdSet.has(d.id) ? { ...d, selected: select } : d
            ),
          }
        : prev
    );

    try {
      await mutationRequest({
        url: "/api/admin-preview-import",
        method: "POST",
        body: { action: "set-selection", draftIds: selectableIds, selected: select },
      });
    } catch {
      setStaged((prev) =>
        prev
          ? {
              ...prev,
              drafts: prev.drafts.map((d) =>
                selectableIdSet.has(d.id) ? { ...d, selected: !select } : d
              ),
            }
          : prev
      );
      snackbar.enqueueSnackbar("Massenauswahl konnte nicht gespeichert werden.", {
        variant: "error",
      });
    }
  };

  const onSaveDraft = async (draftId: string, updatedValues: Partial<IssueEditorFormValues>) => {
    try {
      const data = await mutationRequest<{
        staged?: StagedPreviewImport;
        draft?: StagedPreviewDraft;
      }>({
        url: "/api/admin-preview-import",
        method: "POST",
        body: {
          action: "update-draft",
          draftId,
          values: updatedValues,
        },
      });

      if (data.staged) {
        setStaged(data.staged);
      }
      snackbar.enqueueSnackbar("Entwurf aktualisiert.", { variant: "success" });
    } catch (err) {
      snackbar.enqueueSnackbar(
        err instanceof Error ? err.message : "Fehler beim Speichern des Eintrags.",
        { variant: "error" }
      );
      throw err;
    }
  };

  const onManualUpload = async () => {
    if (!uploadFile) return;
    setLoading(true);
    try {
      const formData = new FormData();
      formData.set("file", uploadFile);
      const res = await fetch("/api/admin-preview-import", {
        method: "POST",
        body: formData,
      });
      const rawText = await res.text().catch(() => "");
      let data: { error?: string; staged?: StagedPreviewImport } = {};
      try {
        if (rawText) data = JSON.parse(rawText);
      } catch {
        throw new Error(
          res.status === 504
            ? "Server-Timeout (504): Die PDF-Analyse dauerte länger als das Proxy-Limit."
            : `Serverfehler (${res.status}): Die Datei konnte nicht verarbeitet werden.`
        );
      }
      if (!res.ok) throw new Error(data.error || "Upload fehlgeschlagen");
      snackbar.enqueueSnackbar("PDF erfolgreich analysiert.", {
        variant: "success",
      });
      if (data.staged) setStaged(data.staged);
      setUploadFile(null);
      router.refresh();
    } catch (err) {
      snackbar.enqueueSnackbar(err instanceof Error ? err.message : "Fehler beim Upload", {
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const hasCommittedDrafts = React.useMemo(
    () => staged?.drafts.some((d) => d.status === "COMMITTED") ?? false,
    [staged?.drafts]
  );

  const selectedCount = staged?.drafts.filter((d) => d.selected && d.status !== "COMMITTED").length ?? 0;

  // View 1: Staged Preview is loaded
  if (staged && staged.status !== "DISCARDED") {
    return (
      <>
        <FormPageShell
          maxWidth={false}
          title={staged.title}
          subtitle={`${staged.fileName} • ${staged.inScopeDrafts} Einträge im Marvel-Umfeld (${staged.totalDrafts} gesamt)`}
          busy={loading || committing}
          headerAction={
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Button
                variant="outlined"
                color={staged.status === "COMMITTED" || hasCommittedDrafts ? "inherit" : "error"}
                size="small"
                disabled={loading || committing}
                onClick={() => {
                  if (staged.status === "COMMITTED") {
                    void onCompleteOrDiscard("complete");
                  } else {
                    setConfirmDiscardOpen(true);
                  }
                }}
              >
                {staged.status === "COMMITTED"
                  ? "Abschließen"
                  : hasCommittedDrafts
                  ? "Review abschließen"
                  : "Verwerfen"}
              </Button>
              <Button
                variant="contained"
                color="primary"
                size="small"
                disabled={loading || committing || selectedCount === 0}
                onClick={onCommitBatch}
                startIcon={committing ? <CircularProgress size={16} color="inherit" /> : null}
              >
                {committing ? "Importiere..." : `${selectedCount} Ausgaben importieren`}
              </Button>
            </Stack>
          }
        >
          <Stack spacing={2}>
              {staged.status === "COMMITTED" && (
                <Alert severity="success">
                  Alle Ausgaben dieser Vorschau wurden importiert oder abgeschlossen.
                </Alert>
              )}

            {/* Unified Tabs (full width, scrollable) */}
            <Tabs
              value={activeTab}
              onChange={(_, val) => {
                setActiveTab(val);
                setStatusFilter("ALL");
              }}
              variant="scrollable"
              scrollButtons="auto"
              allowScrollButtonsMobile
              sx={{ borderBottom: 1, borderColor: "divider" }}
            >
              <Tab
                value="inScope"
                label={`Marvel (${inScopeDrafts.length})`}
                sx={{ textTransform: "none", fontWeight: 600 }}
              />
              <Tab
                value="outOfScope"
                label={`Weitere Titel (${outOfScopeDrafts.length})`}
                sx={{ textTransform: "none", fontWeight: 600 }}
              />
            </Tabs>

            {/* Unified Search + Status Chips Toolbar */}
            <Stack
              direction={{ xs: "column", md: "row" }}
              spacing={1.5}
              alignItems={{ xs: "stretch", md: "center" }}
              justifyContent="space-between"
            >
              <TextField
                size="small"
                placeholder="Suche nach Titel, Serie, Bestellcode..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                sx={{ flex: 1, maxWidth: { md: 420 } }}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                      </InputAdornment>
                    ),
                    endAdornment: searchQuery ? (
                      <InputAdornment position="end">
                        <IconButton
                          size="small"
                          aria-label="Suche leeren"
                          onClick={() => setSearchQuery("")}
                        >
                          <ClearIcon fontSize="small" />
                        </IconButton>
                      </InputAdornment>
                    ) : null,
                  },
                }}
              />

              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
                <Chip
                  label={`Alle (${tabCounts.all})`}
                  size="small"
                  clickable
                  color={statusFilter === "ALL" ? "primary" : "default"}
                  variant={statusFilter === "ALL" ? "filled" : "outlined"}
                  onClick={() => setStatusFilter("ALL")}
                />
                {tabCounts.committed > 0 && (
                  <Chip
                    label={`${tabCounts.committed} Importiert`}
                    color="success"
                    size="small"
                    clickable
                    variant={statusFilter === "COMMITTED" ? "filled" : "outlined"}
                    onClick={() =>
                      setStatusFilter((prev) => (prev === "COMMITTED" ? "ALL" : "COMMITTED"))
                    }
                  />
                )}
                <Chip
                  label={`${tabCounts.ready} Bereit`}
                  color="success"
                  size="small"
                  clickable
                  variant={statusFilter === "READY" ? "filled" : "outlined"}
                  onClick={() => setStatusFilter((prev) => (prev === "READY" ? "ALL" : "READY"))}
                />
                <Chip
                  label={`${tabCounts.newSeries} Neue Serien`}
                  color="warning"
                  size="small"
                  clickable
                  variant={statusFilter === "NEW_SERIES" ? "filled" : "outlined"}
                  onClick={() =>
                    setStatusFilter((prev) => (prev === "NEW_SERIES" ? "ALL" : "NEW_SERIES"))
                  }
                />
                {tabCounts.duplicate > 0 && (
                  <Chip
                    label={`${tabCounts.duplicate} Bereits vorhanden`}
                    size="small"
                    clickable
                    color={statusFilter === "DUPLICATE" ? "primary" : "default"}
                    variant={statusFilter === "DUPLICATE" ? "filled" : "outlined"}
                    onClick={() =>
                      setStatusFilter((prev) => (prev === "DUPLICATE" ? "ALL" : "DUPLICATE"))
                    }
                  />
                )}
              </Stack>
            </Stack>

            {/* Unified Selection Bar */}
            {filteredDrafts.length > 0 ? (
              <AdminSelectionBar
                checked={
                  selectableDrafts.length > 0 &&
                  selectableDrafts.every((d) => d.selected)
                }
                indeterminate={
                  selectableDrafts.some((d) => d.selected) &&
                  !selectableDrafts.every((d) => d.selected)
                }
                disabled={selectableDrafts.length === 0 || loading || committing}
                onToggleAll={() => {
                  const allSelected =
                    selectableDrafts.length > 0 && selectableDrafts.every((d) => d.selected);
                  void onSelectAllVisible(!allSelected);
                }}
                summaryText={
                  selectedCount > 0
                    ? `${selectedCount} ausgewählt (${filteredDrafts.length} in dieser Ansicht)`
                    : `${filteredDrafts.length} Einträge in dieser Ansicht`
                }
                actions={
                  selectableDrafts.length > 0 ? (
                    <>
                      <Button
                        size="small"
                        variant="text"
                        color="inherit"
                        onClick={() => void onSelectAllVisible(false)}
                      >
                        Auswahl aufheben
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => void onSelectAllVisible(true)}
                      >
                        Alle wählen
                      </Button>
                    </>
                  ) : null
                }
              />
            ) : null}

              {/* Unified Card List (Desktop & Mobile) */}
              <Stack spacing={1.25}>
                {filteredDrafts.length === 0 ? (
                  <AdminEmptyState
                    title="Keine Einträge gefunden"
                    description="Für den aktuellen Filter oder Suchbegriff gibt es keine Treffer."
                  />
                ) : (
                  filteredDrafts.map((draft) => {
                    const priceText = formatGermanPrice(draft.issue.price);
                    const storyLabel =
                      draft.isVariant && draft.issue.storiesCount === 0
                        ? "Vererbt (Variant)"
                        : draft.issue.storiesSummary || `${draft.issue.storiesCount} Story(s)`;

                    return (
                      <Paper
                        key={draft.id}
                        variant="outlined"
                        sx={{
                          px: { xs: 1.5, sm: 2 },
                          py: 1.5,
                          borderRadius: "14px",
                          backgroundColor:
                            draft.status === "COMMITTED" ? "action.hover" : "background.paper",
                          opacity:
                            draft.status === "COMMITTED"
                              ? 0.72
                              : draft.status === "DUPLICATE"
                                ? 0.6
                                : 1,
                        }}
                      >
                        <Box
                          sx={{
                            display: "flex",
                            flexDirection: { xs: "column", md: "row" },
                            alignItems: { xs: "stretch", md: "center" },
                            justifyContent: "space-between",
                            gap: 1.5,
                          }}
                        >
                          <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.25, flex: 1, minWidth: 0 }}>
                            <Checkbox
                              size="small"
                              sx={{ p: 0.5, mt: -0.25, flexShrink: 0 }}
                              checked={draft.selected}
                              disabled={draft.status === "COMMITTED"}
                              onChange={() => void onToggleDraft(draft.id)}
                            />
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                              <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                                {draft.status === "COMMITTED" && (
                                  <Tooltip title={draft.statusMessage || "Bereits in Datenbank importiert"}>
                                    <Chip label="Importiert" color="success" size="small" />
                                  </Tooltip>
                                )}
                                {draft.status === "READY" && (
                                  <Chip label="Bereit" color="success" size="small" variant="outlined" />
                                )}
                                {draft.status === "NEW_SERIES" && (
                                  <Tooltip title="Serie wird beim Import neu angelegt">
                                    <Chip label="Neue Serie" color="warning" size="small" variant="outlined" />
                                  </Tooltip>
                                )}
                                {draft.status === "DUPLICATE" && (
                                  <Tooltip title={draft.statusMessage || "Bereits in Datenbank vorhanden"}>
                                    <Chip label="In DB" size="small" variant="outlined" />
                                  </Tooltip>
                                )}
                                {draft.isVariant && <Chip label="Variant" size="small" />}
                                {draft.issueCode ? (
                                  <Typography variant="caption" fontFamily="monospace" color="text.secondary">
                                    {draft.issueCode}
                                  </Typography>
                                ) : null}
                              </Stack>

                              <Typography variant="subtitle1" fontWeight={700} sx={{ mt: 0.25, overflowWrap: "anywhere" }}>
                                {draft.issue.title || draft.series.title} #{draft.issue.number}
                                {draft.issue.variant ? ` (${draft.issue.variant})` : ""}
                              </Typography>

                              <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
                                {draft.series.title} · {draft.series.publisherName} (Vol. {draft.series.volume})
                                {" • "}
                                {draft.issue.format || "Softcover"}
                                {priceText ? ` • ${priceText}` : ""}
                                {` • ${formatGermanDate(draft.issue.releasedate)}`}
                              </Typography>

                              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.25 }}>
                                {storyLabel}
                              </Typography>
                            </Box>
                          </Box>

                          <Box sx={{ display: "flex", justifyContent: "flex-end", flexShrink: 0 }}>
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<EditOutlinedIcon fontSize="small" />}
                              onClick={() => setEditingDraft(draft)}
                            >
                              Bearbeiten
                            </Button>
                          </Box>
                        </Box>
                      </Paper>
                    );
                  })
                )}
              </Stack>
          </Stack>
        </FormPageShell>

        <DraftEditDialog
          open={Boolean(editingDraft)}
          draft={editingDraft}
          session={props.session}
          onClose={() => setEditingDraft(null)}
          onSave={onSaveDraft}
        />

        <ConfirmDialog
          open={confirmDiscardOpen}
          title={hasCommittedDrafts ? "Vorschau-Review abschließen?" : "Import-Vorschau verwerfen?"}
          description={
            hasCommittedDrafts
              ? `Die bereits importierten Ausgaben bleiben erhalten. Die restlichen Einträge aus „${staged.title}“ werden übersprungen und diese Vorschau wird als erledigt markiert.`
              : `Die aktuell vorbereitete Vorschau („${staged.title}“) wird verworfen und aus der Review-Queue entfernt.`
          }
          confirmLabel={hasCommittedDrafts ? "Review abschließen" : "Verwerfen"}
          confirmColor={hasCommittedDrafts ? "primary" : "error"}
          onCancel={() => setConfirmDiscardOpen(false)}
          onConfirm={() => void onCompleteOrDiscard(hasCommittedDrafts ? "complete" : "discard")}
        />
      </>
    );
  }

  // View 2: Idle State (No staged preview currently waiting)
  return (
    <FormPageShell
      maxWidth={false}
      title="Panini-Vorschau Import"
      subtitle="Vorschau-Erkennung und Vorbereitung zur Übernahme in den Katalog"
      busy={loading}
      headerAction={
        <Button
          variant="contained"
          color="primary"
          size="small"
          disabled={loading}
          onClick={() => onTriggerCheck(false)}
          startIcon={loading ? <CircularProgress size={16} color="inherit" /> : null}
        >
          {loading ? "Prüfe..." : "Nach Vorschau suchen"}
        </Button>
      }
    >
      <Stack spacing={2.5}>
        <Typography variant="body2" color="text.secondary">
          Aktuell liegt keine ausstehende Vorschau zur Prüfung vor. Der automatische Hintergrundjob
          prüft täglich auf neue Veröffentlichungen. Sie können die Prüfung jederzeit manuell anstoßen
          oder eine Vorschau-PDF direkt hochladen.
        </Typography>

        <Divider />

        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: "14px", backgroundColor: "background.paper" }}>
          <Stack spacing={1.5}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
              Manuelle PDF-Verarbeitung
            </Typography>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ xs: "stretch", sm: "center" }}>
              <Button component="label" variant="outlined" size="small" disabled={loading}>
                Datei auswählen
                <input
                  hidden
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                />
              </Button>
              <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                {uploadFile ? uploadFile.name : "Keine Datei ausgewählt"}
              </Typography>
              <Button
                variant="contained"
                color="primary"
                size="small"
                disabled={!uploadFile || loading}
                onClick={onManualUpload}
              >
                Analysieren
              </Button>
            </Stack>
          </Stack>
        </Paper>
      </Stack>
    </FormPageShell>
  );
}
