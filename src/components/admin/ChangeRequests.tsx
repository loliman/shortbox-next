"use client";

import React from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  CardContent,
  CardHeader,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  InputAdornment,
  Link,
  Pagination,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import SearchIcon from "@mui/icons-material/Search";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import CheckIcon from "@mui/icons-material/Check";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { generateLabel } from "../../lib/routes/hierarchy";
import { useSnackbarBridge } from "../generic/useSnackbarBridge";
import { mutationRequest } from "../../lib/client/mutation-request";
import {
  asRecord,
  buildIssueSubtitle,
  classifyChangeRequest,
  computeIssueFieldDiffs,
  isUsIssueRecord,
  parseJsonRecord,
  parseWatchdogFinding,
  readText,
  type ChangeRequestCategory,
  type ChangeRequestFilterCategory,
  type ParsedWatchdogFinding,
} from "../../services/change-request-service";
import type { SessionData } from "../../types/session";
import type { SelectedRoot } from "../../types/domain";
import type { LayoutRouteData, RouteQuery } from "../../types/route-ui";

type SnackbarVariant = "success" | "error" | "warning" | "info";

type ChangeRequestEntry = {
  id?: string | number | null;
  issueId?: string | null;
  createdAt?: string | null;
  type?: string | null;
  category?: ChangeRequestCategory;
  changeRequest?: unknown;
};

type ChangeRequestCounts = Record<"all" | ChangeRequestCategory, number>;

export interface ChangeRequestsPageData {
  items: ChangeRequestEntry[];
  totalCount: number;
  filteredCount: number;
  page: number;
  pageSize: number;
  counts: ChangeRequestCounts;
}

interface ChangeRequestsProps {
  selected: LayoutRouteData["selected"];
  level: LayoutRouteData["level"];
  us: boolean;
  query?: RouteQuery | null;
  initialFilterCount?: number | null;
  initialItems?: ChangeRequestEntry[];
  initialPage?: ChangeRequestsPageData;
  initialPublisherNodes?: Array<{ id?: string | null; name?: string | null; us?: boolean | null }>;
  changeRequestsCount?: number;
  session?: SessionData | null;
  enqueueSnackbar?: (message: string, options?: { variant?: SnackbarVariant }) => void;
}

const DEFAULT_COUNTS: ChangeRequestCounts = {
  all: 0,
  user_report: 0,
  wiki_renamed: 0,
  wiki_content_changed: 0,
  wiki_missing: 0,
};

const CATEGORY_TABS: Array<{ value: ChangeRequestFilterCategory; label: string }> = [
  { value: "all", label: "Alle" },
  { value: "user_report", label: "User-Meldungen" },
  { value: "wiki_renamed", label: "Wiki Umbenennungen" },
  { value: "wiki_content_changed", label: "Wiki Änderungen" },
  { value: "wiki_missing", label: "Wiki Fehlend" },
];

function ChangeRequestsPage(props: Readonly<ChangeRequestsProps>) {
  const canAdmin = Boolean(props.session?.canAdmin);

  const initialPageData: ChangeRequestsPageData = props.initialPage ?? {
    items: props.initialItems ?? [],
    totalCount: props.initialItems?.length ?? 0,
    filteredCount: props.initialItems?.length ?? 0,
    page: 1,
    pageSize: 25,
    counts: DEFAULT_COUNTS,
  };

  const [pageData, setPageData] = React.useState<ChangeRequestsPageData>(initialPageData);
  const [category, setCategory] = React.useState<ChangeRequestFilterCategory>("all");
  const [searchInput, setSearchInput] = React.useState("");
  const [activeSearch, setActiveSearch] = React.useState("");
  const [page, setPage] = React.useState(initialPageData.page || 1);
  const [direction, setDirection] = React.useState<"asc" | "desc">("asc");
  const [selectedIds, setSelectedIds] = React.useState<Record<string, boolean>>({});
  const [loading, setLoading] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [confirmBulkAction, setConfirmBulkAction] = React.useState<{
    action: "accept" | "discard";
    mode: "selected" | "category";
    count: number;
  } | null>(null);

  const fetchPage = React.useCallback(
    async (opts?: {
      nextCategory?: ChangeRequestFilterCategory;
      nextSearch?: string;
      nextPage?: number;
      nextDirection?: "asc" | "desc";
    }) => {
      const targetCategory = opts?.nextCategory ?? category;
      const targetSearch = opts?.nextSearch ?? activeSearch;
      const targetPage = opts?.nextPage ?? page;
      const targetDirection = opts?.nextDirection ?? direction;

      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          order: "createdAt",
          direction: targetDirection,
          page: String(targetPage),
          pageSize: "25",
          category: targetCategory,
        });
        if (targetSearch.trim()) {
          params.set("search", targetSearch.trim());
        }

        const response = await fetch(`/api/change-requests?${params.toString()}`, {
          cache: "no-store",
        });
        if (!response.ok) {
          throw new Error(`Change requests request failed: ${response.status}`);
        }
        const payload = (await response.json()) as ChangeRequestsPageData;
        setPageData(payload);
        setSelectedIds({});
      } catch (nextError) {
        setError(nextError instanceof Error ? nextError.message : "Fehler beim Laden");
      } finally {
        setLoading(false);
      }
    },
    [activeSearch, category, direction, page]
  );

  const visibleItems = pageData.items || [];
  const totalPages = Math.max(1, Math.ceil((pageData.filteredCount || 0) / (pageData.pageSize || 25)));

  const selectedIdList = React.useMemo(
    () => Object.keys(selectedIds).filter((id) => selectedIds[id]),
    [selectedIds]
  );

  const allPageSelected =
    visibleItems.length > 0 &&
    visibleItems.every((entry) => {
      const id = readText(entry.id);
      return id.length > 0 && Boolean(selectedIds[id]);
    });

  const handleToggleAllOnPage = () => {
    if (allPageSelected) {
      setSelectedIds({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const entry of visibleItems) {
      const id = readText(entry.id);
      if (id) next[id] = true;
    }
    setSelectedIds(next);
  };

  const handleToggleOne = (id: string) => {
    setSelectedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleDiscard = async (id: string) => {
    try {
      setBusy(true);
      await mutationRequest({
        url: "/api/change-requests",
        method: "DELETE",
        body: { id },
      });
      props.enqueueSnackbar?.("Change Request verworfen.", { variant: "success" });
      await fetchPage();
    } catch (discardError) {
      const message =
        discardError instanceof Error && discardError.message ? `: ${discardError.message}` : "";
      props.enqueueSnackbar?.(`Verwerfen fehlgeschlagen${message}`, { variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async (id: string) => {
    try {
      setBusy(true);
      await mutationRequest({
        url: "/api/change-requests",
        method: "PATCH",
        body: { id },
      });
      props.enqueueSnackbar?.("Change Request akzeptiert und aktualisiert.", {
        variant: "success",
      });
      await fetchPage();
    } catch (acceptError) {
      const message =
        acceptError instanceof Error && acceptError.message ? `: ${acceptError.message}` : "";
      props.enqueueSnackbar?.(`Akzeptieren fehlgeschlagen${message}`, { variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const executeConfirmedBulkAction = async () => {
    if (!confirmBulkAction) return;
    const { action, mode } = confirmBulkAction;
    setConfirmBulkAction(null);

    try {
      setBusy(true);
      const body =
        mode === "selected"
          ? { ids: selectedIdList }
          : { category };

      const result = await mutationRequest<{
        acceptedCount?: number;
        failedCount?: number;
        deletedCount?: number;
      }>({
        url: "/api/change-requests",
        method: action === "accept" ? "PATCH" : "DELETE",
        body,
      });

      if (action === "accept") {
        const accepted = result.acceptedCount ?? 0;
        const failed = result.failedCount ?? 0;
        if (failed > 0) {
          props.enqueueSnackbar?.(
            `${accepted} übernommen, ${failed} fehlgeschlagen (z. B. Nummern-/Serienkonflikt – bitte manuell prüfen).`,
            { variant: "warning" }
          );
        } else {
          props.enqueueSnackbar?.(`${accepted} Einträge wurden übernommen.`, {
            variant: "success",
          });
        }
      } else {
        const deleted = result.deletedCount ?? 0;
        props.enqueueSnackbar?.(`${deleted} Einträge wurden verworfen.`, {
          variant: "success",
        });
      }
      await fetchPage({ nextPage: 1 });
      setPage(1);
    } catch (bulkError) {
      const message =
        bulkError instanceof Error && bulkError.message ? `: ${bulkError.message}` : "";
      props.enqueueSnackbar?.(`Bulk-Aktion fehlgeschlagen${message}`, { variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const handleCategoryChange = (_event: React.SyntheticEvent, nextValue: ChangeRequestFilterCategory) => {
    setCategory(nextValue);
    setPage(1);
    void fetchPage({ nextCategory: nextValue, nextPage: 1 });
  };

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setActiveSearch(searchInput);
    setPage(1);
    void fetchPage({ nextSearch: searchInput, nextPage: 1 });
  };

  const handlePageChange = (_event: React.ChangeEvent<unknown>, nextPage: number) => {
    setPage(nextPage);
    void fetchPage({ nextPage });
  };

  const handleToggleDirection = () => {
    const nextDir = direction === "asc" ? "desc" : "asc";
    setDirection(nextDir);
    setPage(1);
    void fetchPage({ nextDirection: nextDir, nextPage: 1 });
  };

  return (
    <>
      <CardHeader
        title="Change Requests"
        subheader={`${pageData.totalCount} offene Einträge gesamt`}
      />
      <CardContent sx={{ pt: 0 }}>
        <Stack spacing={2}>
          <Tabs
            value={category}
            onChange={handleCategoryChange}
            variant="scrollable"
            scrollButtons="auto"
            sx={{ borderBottom: 1, borderColor: "divider" }}
          >
            {CATEGORY_TABS.map((tab) => {
              const count = pageData.counts?.[tab.value] ?? 0;
              return (
                <Tab
                  key={tab.value}
                  value={tab.value}
                  label={`${tab.label} (${count})`}
                />
              );
            })}
          </Tabs>

          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={1.5}
            alignItems={{ xs: "stretch", md: "center" }}
            justifyContent="space-between"
          >
            <Box
              component="form"
              onSubmit={handleSearchSubmit}
              sx={{ display: "flex", gap: 1, flex: 1, maxWidth: { md: 420 } }}
            >
              <TextField
                size="small"
                fullWidth
                placeholder="Suche nach Serie, Ausgabe, Wiki-Titel..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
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
              <Button type="submit" variant="outlined" size="small" disabled={loading}>
                Suchen
              </Button>
            </Box>

            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
              <Button size="small" variant="text" onClick={handleToggleDirection} disabled={loading}>
                Sortierung: {direction === "asc" ? "Älteste zuerst" : "Neueste zuerst"}
              </Button>

              {canAdmin && pageData.filteredCount > 0 ? (
                <>
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    disabled={busy || loading}
                    onClick={() =>
                      setConfirmBulkAction({
                        action: "discard",
                        mode: "category",
                        count: pageData.filteredCount,
                      })
                    }
                  >
                    Alle {pageData.filteredCount} verwerfen
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    color="primary"
                    disabled={busy || loading}
                    onClick={() =>
                      setConfirmBulkAction({
                        action: "accept",
                        mode: "category",
                        count: pageData.filteredCount,
                      })
                    }
                  >
                    Alle {pageData.filteredCount} übernehmen
                  </Button>
                </>
              ) : null}
            </Stack>
          </Stack>

          {canAdmin && visibleItems.length > 0 ? (
            <Paper
              variant="outlined"
              sx={{
                px: 1.5,
                py: 0.75,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 1,
              }}
            >
              <Stack direction="row" alignItems="center" spacing={1}>
                <Checkbox
                  size="small"
                  checked={allPageSelected}
                  indeterminate={selectedIdList.length > 0 && !allPageSelected}
                  onChange={handleToggleAllOnPage}
                />
                <Typography variant="body2" color="text.secondary">
                  {selectedIdList.length > 0
                    ? `${selectedIdList.length} ausgewählt`
                    : `Seite ${page} von ${totalPages} (${pageData.filteredCount} Treffer)`}
                </Typography>
              </Stack>

              {selectedIdList.length > 0 ? (
                <Stack direction="row" spacing={1}>
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    startIcon={<DeleteOutlineIcon />}
                    disabled={busy}
                    onClick={() =>
                      setConfirmBulkAction({
                        action: "discard",
                        mode: "selected",
                        count: selectedIdList.length,
                      })
                    }
                  >
                    Auswahl verwerfen
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<CheckIcon />}
                    disabled={busy}
                    onClick={() =>
                      setConfirmBulkAction({
                        action: "accept",
                        mode: "selected",
                        count: selectedIdList.length,
                      })
                    }
                  >
                    Auswahl übernehmen
                  </Button>
                </Stack>
              ) : null}
            </Paper>
          ) : null}

          {loading ? (
            <Typography variant="body2" color="text.secondary">
              Lade Change Requests...
            </Typography>
          ) : null}

          {error ? (
            <Alert severity="warning">
              Change Requests konnten aktuell nicht geladen werden ({error}).
            </Alert>
          ) : null}

          {!loading && !error && visibleItems.length === 0 ? (
            <Alert severity="info">Keine offenen Change Requests in dieser Ansicht.</Alert>
          ) : null}

          <Box>
            {visibleItems.map((entry, idx) => {
              const id = readText(entry.id);
              const isLast = idx === visibleItems.length - 1;
              const entryCategory =
                entry.category ??
                classifyChangeRequest({ type: entry.type, changeRequest: entry.changeRequest });
              const watchdog = parseWatchdogFinding(entry.changeRequest, entry.type);
              const rawPayload = parseJsonRecord(entry.changeRequest) || {};
              const rawIssue = asRecord(rawPayload.issue) || {};
              const rawItem = asRecord(rawPayload.item) || {};
              const userNote = readText(rawPayload.note);
              const isUs = isUsIssueRecord(rawIssue) || isUsIssueRecord(rawItem);
              const fieldDiffs = watchdog
                ? []
                : computeIssueFieldDiffs(rawIssue, rawItem, isUs);

              const title = watchdog
                ? watchdog.label
                : `${generateLabel({ series: rawIssue.series as SelectedRoot["series"] })} #${readText(rawIssue.number)}`;

              const subtitle = watchdog
                ? `${watchdog.entityType === "SERIES" ? "US-Serie" : "US-Ausgabe"}${
                    watchdog.wikiPageId ? ` • Wiki Page #${watchdog.wikiPageId}` : ""
                  }`
                : buildIssueSubtitle(rawIssue);

              return (
                <Accordion
                  key={id}
                  disableGutters
                  sx={{
                    borderRadius:
                      idx === 0
                        ? isLast
                          ? "8px"
                          : "8px 8px 0 0"
                        : isLast
                          ? "0 0 8px 8px"
                          : "0",
                    mb: isLast ? 0 : 1,
                    border: "1px solid",
                    borderColor: "divider",
                    backgroundColor: "background.paper",
                    overflow: "hidden",
                    "&:before": { display: "none" },
                  }}
                >
                  <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                    <Stack
                      direction="row"
                      spacing={1.5}
                      alignItems="center"
                      sx={{ width: "100%", pr: 1 }}
                    >
                      {canAdmin ? (
                        <Checkbox
                          size="small"
                          checked={Boolean(selectedIds[id])}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => handleToggleOne(id)}
                        />
                      ) : null}

                      <Stack sx={{ flex: 1, minWidth: 0 }}>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                          <Typography variant="caption" color="text.secondary">
                            {formatDateTime(entry.createdAt)}
                          </Typography>
                          <CategoryChip category={entryCategory} />
                        </Stack>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700 }} noWrap>
                          {title}
                        </Typography>
                        <Typography variant="body2" color="text.secondary" noWrap>
                          {subtitle}
                        </Typography>
                      </Stack>
                    </Stack>
                  </AccordionSummary>

                  <AccordionDetails>
                    <Stack spacing={1.5}>
                      {userNote ? (
                        <Alert severity="info" variant="outlined">
                          <strong>Hinweis des Meldenden:</strong> {userNote}
                        </Alert>
                      ) : null}

                      {watchdog ? (
                        <WatchdogDiffView finding={watchdog} />
                      ) : (
                        <StructuredIssueDiffView diffs={fieldDiffs} hasNote={Boolean(userNote)} />
                      )}

                      <Divider />

                      {canAdmin ? (
                        <Stack direction="row" spacing={1} justifyContent="flex-end">
                          <Button
                            color="error"
                            variant="outlined"
                            disabled={busy}
                            onClick={() => handleDiscard(id)}
                          >
                            {watchdog ? "Ignorieren" : "Verwerfen"}
                          </Button>
                          <Button
                            disabled={busy}
                            variant="contained"
                            onClick={() => handleAccept(id)}
                          >
                            {watchdog ? "Wiki-Stand übernehmen" : "Änderung übernehmen"}
                          </Button>
                        </Stack>
                      ) : null}
                    </Stack>
                  </AccordionDetails>
                </Accordion>
              );
            })}
          </Box>

          {totalPages > 1 ? (
            <Box sx={{ display: "flex", justifyContent: "center", pt: 1 }}>
              <Pagination
                count={totalPages}
                page={page}
                onChange={handlePageChange}
                color="primary"
                showFirstButton
                showLastButton
              />
            </Box>
          ) : null}
        </Stack>
      </CardContent>

      <Dialog open={Boolean(confirmBulkAction)} onClose={() => setConfirmBulkAction(null)}>
        <DialogTitle>
          {confirmBulkAction?.action === "accept"
            ? "Einträge gesammelt übernehmen?"
            : "Einträge gesammelt verwerfen?"}
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            {confirmBulkAction?.action === "accept"
              ? `Es werden ${confirmBulkAction?.count ?? 0} Change Requests automatisch angewendet und aus der Queue entfernt.`
              : `Es werden ${confirmBulkAction?.count ?? 0} Change Requests unwiderruflich verworfen.`}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmBulkAction(null)}>Abbrechen</Button>
          <Button
            variant="contained"
            color={confirmBulkAction?.action === "discard" ? "error" : "primary"}
            onClick={executeConfirmedBulkAction}
          >
            Bestätigen
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

function CategoryChip({ category }: Readonly<{ category: ChangeRequestCategory }>) {
  switch (category) {
    case "user_report":
      return <Chip size="small" label="User-Meldung" color="primary" variant="outlined" />;
    case "wiki_renamed":
      return <Chip size="small" label="Wiki umbenannt" color="warning" variant="outlined" />;
    case "wiki_content_changed":
      return <Chip size="small" label="Wiki geändert" color="info" variant="outlined" />;
    case "wiki_missing":
      return <Chip size="small" label="Wiki fehlt" color="error" variant="outlined" />;
  }
}

function WatchdogDiffView({ finding }: Readonly<{ finding: ParsedWatchdogFinding }>) {
  const titleUnchanged =
    finding.localWikiTitle &&
    finding.fandomWikiTitle &&
    finding.localWikiTitle === finding.fandomWikiTitle;

  return (
    <Stack spacing={1}>
      {titleUnchanged && finding.kind === "wiki_renamed" ? (
        <Alert severity="info" variant="outlined">
          Lokaler und entfernter Wiki-Titel sind identisch (vermutlich nur abweichende Groß-/Kleinschreibung oder Leerzeichen bei Anlage).
        </Alert>
      ) : null}

      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell sx={{ fontWeight: 600 }}>Feld</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>Lokal (DB)</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>Marvel Fandom Wiki</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            <TableRow>
              <TableCell>Wiki-Titel</TableCell>
              <TableCell sx={{ color: titleUnchanged ? "text.primary" : "error.main" }}>
                {finding.localWikiTitle ? finding.localWikiTitle.replaceAll("_", " ") : "—"}
              </TableCell>
              <TableCell sx={{ color: titleUnchanged ? "text.primary" : "success.main", fontWeight: 600 }}>
                {finding.fandomWikiTitle || "—"}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Revision ID</TableCell>
              <TableCell>{finding.localWikiRevId ?? "—"}</TableCell>
              <TableCell>{finding.fandomWikiRevId ?? "—"}</TableCell>
            </TableRow>
            {finding.wikiUrl ? (
              <TableRow>
                <TableCell>Quelle</TableCell>
                <TableCell colSpan={2}>
                  <Link
                    href={finding.wikiUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}
                  >
                    Auf Marvel Fandom öffnen <OpenInNewIcon fontSize="inherit" />
                  </Link>
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );
}

function StructuredIssueDiffView({
  diffs,
  hasNote = false,
}: Readonly<{ diffs: ReturnType<typeof computeIssueFieldDiffs>; hasNote?: boolean }>) {
  if (diffs.length === 0) {
    if (hasNote) return null;
    return (
      <Alert severity="warning" variant="outlined">
        Keine geänderten Felder erkannt (möglicherweise ein leerer oder veralteter Snapshot).
      </Alert>
    );
  }

  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell sx={{ fontWeight: 600, width: "26%" }}>Feld</TableCell>
            <TableCell sx={{ fontWeight: 600, width: "37%" }}>Aktuell in DB</TableCell>
            <TableCell sx={{ fontWeight: 600, width: "37%" }}>Vorgeschlagene Änderung</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {diffs.map((diff) => (
            <TableRow key={diff.path}>
              <TableCell sx={{ fontWeight: 500 }}>{diff.label}</TableCell>
              <TableCell
                sx={{
                  color: "error.main",
                  textDecoration: diff.before !== "—" ? "line-through" : "none",
                  wordBreak: "break-word",
                }}
              >
                {diff.before}
              </TableCell>
              <TableCell
                sx={{
                  color: "success.main",
                  fontWeight: 600,
                  wordBreak: "break-word",
                }}
              >
                {diff.after}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function formatDateTime(value?: string | null): string {
  if (!value) return "-";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString("de-DE");
}

export default function ChangeRequests(props: Readonly<ChangeRequestsProps>) {
  const snackbarBridge = useSnackbarBridge();

  return <ChangeRequestsPage {...props} {...snackbarBridge} />;
}
