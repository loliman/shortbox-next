"use client";

import React from "react";
import { useRouter } from "next/navigation";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Divider,
  IconButton,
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
import ClearIcon from "@mui/icons-material/Clear";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import FormPageShell from "../form-shell/FormPageShell";
import AdminSelectionBar from "./shared/AdminSelectionBar";
import ConfirmDialog from "./shared/ConfirmDialog";
import { formatAdminDateTime } from "./shared/AdminFormatters";
import { AdminEmptyState, AdminListSkeleton } from "./shared/AdminStates";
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
  enqueueSnackbar?: (
    message: string,
    options?: {
      variant?: SnackbarVariant;
      action?: (key: string | number) => React.ReactNode;
    }
  ) => void;
  closeSnackbar?: (key?: string | number) => void;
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
  const router = useRouter();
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

  const fetchAbortRef = React.useRef<AbortController | null>(null);

  React.useEffect(() => {
    return () => fetchAbortRef.current?.abort();
  }, []);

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

      fetchAbortRef.current?.abort();
      const controller = new AbortController();
      fetchAbortRef.current = controller;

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
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Change requests request failed: ${response.status}`);
        }
        const payload = (await response.json()) as ChangeRequestsPageData;
        if (controller.signal.aborted) return;

        if ((payload.items?.length ?? 0) === 0 && targetPage > 1 && (payload.filteredCount ?? 0) > 0) {
          const fallbackPage = Math.max(1, targetPage - 1);
          setPage(fallbackPage);
          void fetchPage({
            nextCategory: targetCategory,
            nextSearch: targetSearch,
            nextPage: fallbackPage,
            nextDirection: targetDirection,
          });
          return;
        }

        setPageData(payload);
        setSelectedIds({});
      } catch (nextError) {
        if (controller.signal.aborted) return;
        setError(nextError instanceof Error ? nextError.message : "Fehler beim Laden");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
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
      router.refresh();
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
      const res = await mutationRequest<{ item?: unknown; issueUrl?: string | null }>({
        url: "/api/change-requests",
        method: "PATCH",
        body: { id },
      });
      const issueUrl =
        res?.issueUrl ??
        (res?.item && typeof res.item === "object" && "issueUrl" in res.item
          ? (res.item as { issueUrl?: string | null }).issueUrl
          : null);
      props.enqueueSnackbar?.("Change Request akzeptiert und aktualisiert.", {
        variant: "success",
        action: issueUrl
          ? (snackbarId) => (
              <Button
                color="inherit"
                size="small"
                onClick={() => {
                  props.closeSnackbar?.(snackbarId);
                  router.push(issueUrl);
                }}
              >
                Zur Ausgabe
              </Button>
            )
          : undefined,
      });
      router.refresh();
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
      router.refresh();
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
      <FormPageShell
        maxWidth={false}
        title="Change Requests"
        subtitle={`${pageData.totalCount} offene Einträge gesamt`}
        busy={loading || busy}
        headerAction={
          canAdmin && pageData.filteredCount > 0 ? (
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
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
            </Stack>
          ) : null
        }
      >
        <Stack spacing={2}>
            <Tabs
              value={category}
              onChange={handleCategoryChange}
              variant="scrollable"
              scrollButtons="auto"
              allowScrollButtonsMobile
              sx={{ borderBottom: 1, borderColor: "divider" }}
            >
              {CATEGORY_TABS.map((tab) => {
                const count = pageData.counts?.[tab.value] ?? 0;
                return (
                  <Tab
                    key={tab.value}
                    value={tab.value}
                    disabled={loading || busy}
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
                      endAdornment: searchInput ? (
                        <InputAdornment position="end">
                          <IconButton
                            size="small"
                            aria-label="Suche leeren"
                            onClick={() => {
                              setSearchInput("");
                              if (activeSearch) {
                                setActiveSearch("");
                                setPage(1);
                                void fetchPage({ nextSearch: "", nextPage: 1 });
                              }
                            }}
                          >
                            <ClearIcon fontSize="small" />
                          </IconButton>
                        </InputAdornment>
                      ) : null,
                    },
                  }}
                />
                <Button type="submit" variant="outlined" size="small" disabled={loading || busy}>
                  Suchen
                </Button>
              </Box>

              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                <Button
                  size="small"
                  variant="text"
                  onClick={handleToggleDirection}
                  disabled={loading || busy}
                >
                  Sortierung: {direction === "asc" ? "Älteste zuerst" : "Neueste zuerst"}
                </Button>
              </Stack>
            </Stack>

            {canAdmin && visibleItems.length > 0 ? (
              <AdminSelectionBar
                checked={allPageSelected}
                indeterminate={selectedIdList.length > 0 && !allPageSelected}
                disabled={loading || busy}
                onToggleAll={handleToggleAllOnPage}
                summaryText={
                  selectedIdList.length > 0
                    ? `${selectedIdList.length} ausgewählt`
                    : `Seite ${page} von ${totalPages} (${pageData.filteredCount} Treffer)`
                }
                actions={
                  selectedIdList.length > 0 ? (
                    <>
                      <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        startIcon={<DeleteOutlineIcon />}
                        disabled={busy || loading}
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
                        color="primary"
                        startIcon={<CheckIcon />}
                        disabled={busy || loading}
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
                    </>
                  ) : null
                }
              />
            ) : null}

            {error ? (
              <Alert severity="warning">
                Change Requests konnten aktuell nicht geladen werden ({error}).
              </Alert>
            ) : null}

            {loading ? <AdminListSkeleton count={4} /> : null}

            {!loading && !error && visibleItems.length === 0 ? (
              <AdminEmptyState
                title="Keine offenen Change Requests"
                description="In dieser Ansicht liegen aktuell keine Einträge vor."
              />
            ) : null}

            {!loading ? (
              <Stack spacing={1.25}>
                {visibleItems.map((entry) => {
                  const id = readText(entry.id);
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
                      elevation={0}
                      sx={{
                        borderRadius: "14px !important",
                        border: "1px solid",
                        borderColor: "divider",
                        backgroundColor: "background.paper",
                        overflow: "hidden",
                        "&:before": { display: "none" },
                      }}
                    >
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          minWidth: 0,
                          width: "100%",
                        }}
                      >
                        {canAdmin ? (
                          <Box sx={{ pl: { xs: 0.75, sm: 1.25 }, flexShrink: 0 }}>
                            <Checkbox
                              size="small"
                              checked={Boolean(selectedIds[id])}
                              disabled={busy}
                              onChange={() => handleToggleOne(id)}
                            />
                          </Box>
                        ) : null}

                        <AccordionSummary
                          expandIcon={<ExpandMoreIcon />}
                          sx={{
                            flex: 1,
                            minWidth: 0,
                            pl: canAdmin ? 0.5 : 2,
                            "& .MuiAccordionSummary-content": {
                              minWidth: 0,
                              my: 1.25,
                              overflow: "hidden",
                            },
                          }}
                        >
                          <Stack sx={{ flex: 1, minWidth: 0 }}>
                            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                              <Typography variant="caption" color="text.secondary">
                                {formatAdminDateTime(entry.createdAt)}
                              </Typography>
                              <CategoryChip category={entryCategory} />
                            </Stack>
                            <Typography
                              variant="subtitle1"
                              sx={{
                                fontWeight: 700,
                                lineHeight: 1.35,
                                mt: 0.25,
                                overflowWrap: "anywhere",
                              }}
                            >
                              {title}
                            </Typography>
                            <Typography
                              variant="body2"
                              color="text.secondary"
                              sx={{ overflowWrap: "anywhere" }}
                            >
                              {subtitle}
                            </Typography>
                          </Stack>
                        </AccordionSummary>
                      </Box>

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
                            <Stack
                              direction={{ xs: "column-reverse", sm: "row" }}
                              spacing={1}
                              justifyContent="flex-end"
                            >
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
              </Stack>
            ) : null}

            {totalPages > 1 ? (
              <Box sx={{ display: "flex", justifyContent: "center", pt: 1 }}>
                <Pagination
                  count={totalPages}
                  page={page}
                  disabled={loading || busy}
                  onChange={handlePageChange}
                  color="primary"
                  showFirstButton
                  showLastButton
                />
              </Box>
            ) : null}
        </Stack>
      </FormPageShell>

      <ConfirmDialog
        open={Boolean(confirmBulkAction)}
        title={
          confirmBulkAction?.action === "accept"
            ? "Einträge gesammelt übernehmen?"
            : "Einträge gesammelt verwerfen?"
        }
        description={
          confirmBulkAction?.action === "accept"
            ? `Es werden ${confirmBulkAction?.count ?? 0} Change Requests automatisch angewendet und aus der Queue entfernt.`
            : `Es werden ${confirmBulkAction?.count ?? 0} Change Requests unwiderruflich verworfen.`
        }
        confirmColor={confirmBulkAction?.action === "discard" ? "error" : "primary"}
        onCancel={() => setConfirmBulkAction(null)}
        onConfirm={() => void executeConfirmedBulkAction()}
      />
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

      {finding.diffs && finding.diffs.length > 0 ? (
        <StructuredIssueDiffView
          diffs={finding.diffs.map((d) => ({
            path: d.path,
            label: d.label,
            category: d.category === "story" ? "story" : "issue",
            before: d.before,
            after: d.after,
          }))}
        />
      ) : finding.kind === "content_changed" ? (
        <Alert severity="info" variant="outlined">
          Für diesen älteren Change Request liegt noch kein Detail-Diff vor. Beim Übernehmen wird der aktuelle Wiki-Stand automatisch von Marvel Fandom geladen und abgeglichen.
        </Alert>
      ) : null}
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
    <>
      <Stack spacing={1} sx={{ display: { xs: "flex", md: "none" } }}>
        {diffs.map((diff) => (
          <Paper
            key={diff.path}
            variant="outlined"
            sx={{ p: 1.5, borderRadius: "12px", backgroundColor: "background.paper" }}
          >
            <Typography variant="caption" fontWeight={700} color="text.secondary" display="block">
              {diff.label}
            </Typography>
            <Typography
              variant="body2"
              sx={{
                mt: 0.5,
                color: "error.main",
                textDecoration: diff.before !== "—" ? "line-through" : "none",
                overflowWrap: "anywhere",
              }}
            >
              {diff.before}
            </Typography>
            <Typography
              variant="body2"
              sx={{
                mt: 0.25,
                color: "success.main",
                fontWeight: 600,
                overflowWrap: "anywhere",
              }}
            >
              {diff.after}
            </Typography>
          </Paper>
        ))}
      </Stack>

      <TableContainer component={Paper} variant="outlined" sx={{ display: { xs: "none", md: "block" } }}>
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
    </>
  );
}

export default function ChangeRequests(props: Readonly<ChangeRequestsProps>) {
  const snackbarBridge = useSnackbarBridge();

  return <ChangeRequestsPage {...props} {...snackbarBridge} />;
}
