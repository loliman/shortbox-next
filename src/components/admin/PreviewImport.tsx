"use client";

import React from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CardContent from "@mui/material/CardContent";
import CardHeader from "@mui/material/CardHeader";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import SearchIcon from "@mui/icons-material/Search";
import { useRouter } from "next/navigation";
import { mutationRequest } from "../../lib/client/mutation-request";
import { useSnackbarBridge } from "../generic/useSnackbarBridge";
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
    if (props.stagedImport) {
      setStaged(props.stagedImport);
    }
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

  const onDiscard = async () => {
    setConfirmDiscardOpen(false);
    setLoading(true);
    try {
      await mutationRequest<{ success?: boolean }>({
        url: "/api/admin-preview-import",
        method: "DELETE",
      });
      setStaged(null);
      snackbar.enqueueSnackbar("Import-Vorschau verworfen.", { variant: "info" });
      router.refresh();
    } catch (err) {
      snackbar.enqueueSnackbar(err instanceof Error ? err.message : "Verwerfen fehlgeschlagen.", {
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const onToggleDraft = async (draftId: string) => {
    if (!staged) return;
    const target = staged.drafts.find((d) => d.id === draftId);
    const nextSelected = target ? !target.selected : true;

    const nextDrafts = staged.drafts.map((d) =>
      d.id === draftId ? { ...d, selected: nextSelected } : d
    );
    setStaged({ ...staged, drafts: nextDrafts });

    try {
      await mutationRequest({
        url: "/api/admin-preview-import",
        method: "POST",
        body: { action: "toggle-draft", draftId, selected: nextSelected },
      });
    } catch {
      // Revert optimistic toggle if server sync fails
      setStaged(staged);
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

    const nextDrafts = staged.drafts.map((d) =>
      selectableIdSet.has(d.id) ? { ...d, selected: select } : d
    );
    setStaged({ ...staged, drafts: nextDrafts });

    try {
      await mutationRequest({
        url: "/api/admin-preview-import",
        method: "POST",
        body: { action: "set-selection", draftIds: selectableIds, selected: select },
      });
    } catch {
      setStaged(staged);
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
      router.refresh();
    } catch (err) {
      snackbar.enqueueSnackbar(err instanceof Error ? err.message : "Fehler beim Upload", {
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const selectedCount = staged?.drafts.filter((d) => d.selected && d.status !== "COMMITTED").length ?? 0;

  // View 1: Staged Preview is loaded
  if (staged && staged.status !== "DISCARDED") {
    return (
      <>
        <CardHeader
          title={staged.title}
          subheader={`${staged.fileName} • ${staged.inScopeDrafts} Einträge im Marvel-Umfeld (${staged.totalDrafts} gesamt)`}
          action={
            <Stack direction="row" spacing={1} alignItems="center">
              <Button
                variant="outlined"
                color="inherit"
                size="small"
                disabled={loading || committing}
                onClick={() => {
                  if (staged.status === "COMMITTED") {
                    void onDiscard();
                  } else {
                    setConfirmDiscardOpen(true);
                  }
                }}
              >
                {staged.status === "COMMITTED" ? "Abschließen" : "Verwerfen"}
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
        />

        <CardContent sx={{ pt: 1 }}>
          <Stack spacing={2}>
            {staged.status === "COMMITTED" && (
              <Alert severity="success">
                Alle Ausgaben dieser Vorschau wurden importiert oder abgeschlossen.
              </Alert>
            )}

            {/* Tabs + Search */}
            <Stack
              direction={{ xs: "column", md: "row" }}
              justifyContent="space-between"
              alignItems={{ xs: "stretch", md: "center" }}
              spacing={1.5}
            >
              <Tabs
                value={activeTab}
                onChange={(_, val) => {
                  setActiveTab(val);
                  setStatusFilter("ALL");
                }}
              >
                <Tab
                  value="inScope"
                  label={`Marvel (${inScopeDrafts.length})`}
                  sx={{ textTransform: "none", fontWeight: 600 }}
                />
                <Tab
                  value="outOfScope"
                  label={`Weitere Titel (${outOfScopeDrafts.length})`}
                  sx={{ textTransform: "none" }}
                />
              </Tabs>

              <TextField
                size="small"
                placeholder="Suche nach Titel, Serie, Bestellcode..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                sx={{ minWidth: { md: 280 } }}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                }}
              />
            </Stack>

            {/* Interactive Filter Chips & Bulk Selection */}
            <Stack
              direction={{ xs: "column", sm: "row" }}
              justifyContent="space-between"
              alignItems={{ xs: "flex-start", sm: "center" }}
              spacing={1}
            >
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

              <Box>
                <Button
                  size="small"
                  disabled={selectableDrafts.length === 0}
                  onClick={() => void onSelectAllVisible(true)}
                >
                  Alle wählen
                </Button>
                <Button
                  size="small"
                  color="inherit"
                  disabled={selectableDrafts.length === 0}
                  onClick={() => void onSelectAllVisible(false)}
                >
                  Keine
                </Button>
              </Box>
            </Stack>

            {/* Review Table */}
            <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 600 }}>
              <Table stickyHeader size="small">
                <TableHead>
                  <TableRow>
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        disabled={selectableDrafts.length === 0}
                        checked={
                          selectableDrafts.length > 0 &&
                          selectableDrafts.every((d) => d.selected)
                        }
                        indeterminate={
                          selectableDrafts.some((d) => d.selected) &&
                          !selectableDrafts.every((d) => d.selected)
                        }
                        onChange={(e) => void onSelectAllVisible(e.target.checked)}
                      />
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>Status</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Ausgabe</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Serie & Verlag</TableCell>
                    <TableCell sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>Format / Datum</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Enthaltene US-Stories</TableCell>
                    <TableCell sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>Bestellcode</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, whiteSpace: "nowrap" }}>
                      Aktion
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredDrafts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center" sx={{ py: 3, color: "text.secondary" }}>
                        Keine Einträge für den aktuellen Filter vorhanden.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredDrafts.map((draft) => {
                      const priceText = formatGermanPrice(draft.issue.price);
                      const storyLabel =
                        draft.isVariant && draft.issue.storiesCount === 0
                          ? "Vererbt (Variant)"
                          : draft.issue.storiesSummary || `${draft.issue.storiesCount} Story(s)`;

                      return (
                        <TableRow
                          key={draft.id}
                          hover
                          selected={draft.selected}
                          sx={{
                            opacity:
                              draft.status === "COMMITTED"
                                ? 0.65
                                : draft.status === "DUPLICATE"
                                  ? 0.55
                                  : 1,
                            backgroundColor:
                              draft.status === "COMMITTED" ? "action.hover" : undefined,
                          }}
                        >
                          <TableCell padding="checkbox">
                            <Checkbox
                              size="small"
                              checked={draft.selected}
                              disabled={draft.status === "COMMITTED"}
                              onChange={() => void onToggleDraft(draft.id)}
                            />
                          </TableCell>

                          <TableCell sx={{ whiteSpace: "nowrap" }}>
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
                                <Chip
                                  label="Neue Serie"
                                  color="warning"
                                  size="small"
                                  variant="outlined"
                                />
                              </Tooltip>
                            )}
                            {draft.status === "DUPLICATE" && (
                              <Tooltip title={draft.statusMessage || "Bereits in Datenbank vorhanden"}>
                                <Chip label="In DB" size="small" variant="outlined" />
                              </Tooltip>
                            )}
                            {draft.isVariant && (
                              <Chip label="Variant" size="small" sx={{ ml: 0.5 }} />
                            )}
                          </TableCell>

                          <TableCell sx={{ maxWidth: 220 }}>
                            <Typography variant="body2" fontWeight={600} noWrap title={`${draft.issue.title || draft.series.title} #${draft.issue.number}`}>
                              {draft.issue.title || draft.series.title} #{draft.issue.number}
                            </Typography>
                            {draft.issue.variant && (
                              <Typography variant="caption" color="text.secondary" display="block" noWrap>
                                {draft.issue.variant}
                              </Typography>
                            )}
                          </TableCell>

                          <TableCell sx={{ maxWidth: 200 }}>
                            <Typography variant="body2" noWrap title={draft.series.title}>
                              {draft.series.title}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" display="block" noWrap>
                              {draft.series.publisherName} (Vol. {draft.series.volume})
                            </Typography>
                          </TableCell>

                          <TableCell sx={{ whiteSpace: "nowrap" }}>
                            <Typography variant="body2">
                              {draft.issue.format || "Softcover"}
                              {priceText ? ` • ${priceText}` : ""}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" display="block">
                              {formatGermanDate(draft.issue.releasedate)}
                            </Typography>
                          </TableCell>

                          <TableCell sx={{ maxWidth: 220 }}>
                            <Typography variant="body2" noWrap title={storyLabel}>
                              {storyLabel}
                            </Typography>
                          </TableCell>

                          <TableCell sx={{ whiteSpace: "nowrap" }}>
                            <Typography variant="caption" fontFamily="monospace">
                              {draft.issueCode || "-"}
                            </Typography>
                          </TableCell>

                          <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                            <Tooltip title="Eintrag bearbeiten">
                              <span>
                                <IconButton
                                  size="small"
                                  onClick={() => setEditingDraft(draft)}
                                  color="primary"
                                >
                                  <EditOutlinedIcon fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Stack>
        </CardContent>

        <DraftEditDialog
          open={Boolean(editingDraft)}
          draft={editingDraft}
          session={props.session}
          onClose={() => setEditingDraft(null)}
          onSave={onSaveDraft}
        />

        <Dialog open={confirmDiscardOpen} onClose={() => setConfirmDiscardOpen(false)}>
          <DialogTitle>Import-Vorschau verwerfen?</DialogTitle>
          <DialogContent>
            <DialogContentText>
              Die aktuell vorbereitete Vorschau („{staged.title}“) wird verworfen und aus der Review-Queue entfernt.
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setConfirmDiscardOpen(false)}>Abbrechen</Button>
            <Button color="error" variant="contained" onClick={() => void onDiscard()}>
              Verwerfen
            </Button>
          </DialogActions>
        </Dialog>
      </>
    );
  }

  // View 2: Idle State (No staged preview currently waiting)
  return (
    <>
      <CardHeader
        title="Panini-Vorschau Import"
        subheader="Vorschau-Erkennung und Vorbereitung zur Übernahme in den Katalog"
        action={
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
      />

      <CardContent sx={{ pt: 1 }}>
        <Stack spacing={3}>
          <Typography variant="body2" color="text.secondary">
            Aktuell liegt keine ausstehende Vorschau zur Prüfung vor. Der automatische Hintergrundjob
            prüft täglich auf neue Veröffentlichungen. Sie können die Prüfung jederzeit manuell anstoßen
            oder eine Vorschau-PDF direkt hochladen.
          </Typography>

          <Divider />

          <Stack spacing={1.5}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
              Manuelle PDF-Verarbeitung
            </Typography>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems="center">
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
                color="inherit"
                size="small"
                disabled={!uploadFile || loading}
                onClick={onManualUpload}
              >
                Analysieren
              </Button>
            </Stack>
          </Stack>
        </Stack>
      </CardContent>
    </>
  );
}
