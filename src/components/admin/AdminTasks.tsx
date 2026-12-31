"use client";

import React from "react";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import ClearIcon from "@mui/icons-material/Clear";
import SearchIcon from "@mui/icons-material/Search";
import ScienceOutlinedIcon from "@mui/icons-material/ScienceOutlined";
import LockOpenIcon from "@mui/icons-material/LockOpen";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import RefreshIcon from "@mui/icons-material/Refresh";
import { PlayArrowOutlined } from "@mui/icons-material";
import { useSnackbarBridge } from "../generic/useSnackbarBridge";
import { mutationRequest } from "../../lib/client/mutation-request";
import {
  formatRunSummary,
  hasActiveTaskRuns,
  resolveAdminTaskVisualState,
  type AdminTaskVisualState as VisualState,
} from "../../services/admin-task-service";
import type { SessionData } from "../../types/session";
import type { LayoutRouteData, RouteQuery } from "../../types/route-ui";
import FormPageShell from "../form-shell/FormPageShell";
import ConfirmDialog from "./shared/ConfirmDialog";
import { formatAdminDateTime } from "./shared/AdminFormatters";
import { AdminEmptyState, AdminListSkeleton } from "./shared/AdminStates";

type SnackbarVariant = "success" | "error" | "warning" | "info";

type AdminTasksProps = {
  selected: LayoutRouteData["selected"];
  level: LayoutRouteData["level"];
  us: boolean;
  query?: RouteQuery | null;
  initialFilterCount?: number | null;
  initialItems?: AdminTaskItem[];
  initialPublisherNodes?: Array<{ id?: string | null; name?: string | null; us?: boolean | null }>;
  changeRequestsCount?: number;
  session?: SessionData | null;
  enqueueSnackbar?: (message: string, options?: { variant?: SnackbarVariant }) => void;
};

type AdminTaskItem = {
  id?: string | number;
  key?: string;
  name?: string;
  description?: string;
  runs?: RunLike[];
};

const MAX_DETAIL_CHARS = 120000;

const trimDetails = (value: string | null = ""): { text: string; truncated: boolean } => {
  const details = value ?? "";
  if (details.length <= MAX_DETAIL_CHARS) {
    return { text: details, truncated: false };
  }

  return {
    text: details.slice(0, MAX_DETAIL_CHARS),
    truncated: true,
  };
};

type RunLike = {
  id?: string | number | null;
  taskKey?: string | null;
  taskName?: string | null;
  dryRun?: boolean | null;
  triggeredBy?: string | null;
  status?: string | null;
  summary?: string | null;
  details?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
};

const resolveVisualState = resolveAdminTaskVisualState;

const resolveStatusCircleSx = (state: VisualState) => {
  const base = {
    width: 14,
    height: 14,
    borderRadius: "999px",
    border: "1px solid",
    borderColor: "divider",
    flexShrink: 0,
  };

  if (state === "running") {
    return {
      ...base,
      backgroundColor: (theme: { palette: { mode: string; info: { main: string; light: string } } }) =>
        theme.palette.mode === "dark" ? theme.palette.info.light : theme.palette.info.main,
      animation: "admin-run-pulse 1.3s ease-in-out infinite",
      "@keyframes admin-run-pulse": {
        "0%": {
          transform: "scale(0.95)",
          boxShadow: "0 0 0 0 rgba(2, 136, 209, 0.55)",
        },
        "70%": {
          transform: "scale(1)",
          boxShadow: "0 0 0 7px rgba(2, 136, 209, 0)",
        },
        "100%": {
          transform: "scale(0.95)",
          boxShadow: "0 0 0 0 rgba(2, 136, 209, 0)",
        },
      },
    };
  }

  if (state === "queued") {
    return {
      ...base,
      backgroundColor: "success.light",
    };
  }
  if (state === "success") {
    return {
      ...base,
      backgroundColor: "success.main",
    };
  }
  if (state === "failed") {
    return {
      ...base,
      backgroundColor: "error.main",
    };
  }
  return {
    ...base,
    backgroundColor: "action.disabled",
  };
};

const resolveVisualStateLabel = (state: VisualState): string => {
  if (state === "queued") return "QUEUED";
  if (state === "running") return "RUNNING";
  if (state === "success") return "SUCCESS";
  if (state === "failed") return "FAILED";
  return "MISSING";
};

const resolveAggregateTaskState = (runs: Array<RunLike | null | undefined>): VisualState => {
  if (!runs || runs.length === 0) return "missing";
  const latestRun = runs.find(Boolean);
  if (!latestRun) return "missing";
  return resolveVisualState(latestRun);
};

function AdminTasksPage(props: Readonly<AdminTasksProps>) {
  const [runningTaskKey, setRunningTaskKey] = React.useState<string | null>(null);
  const [data, setData] = React.useState<{ adminTasks?: AdminTaskItem[] }>({
    adminTasks: props.initialItems || [],
  });
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);
  const [releasingLocks, setReleasingLocks] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<"ALL" | VisualState>("ALL");
  const [expandedTaskKeys, setExpandedTaskKeys] = React.useState<Record<string, boolean>>({});
  const [confirmAction, setConfirmAction] = React.useState<
    | { type: "live-run"; taskKey: string; taskName: string }
    | { type: "release-locks" }
    | null
  >(null);

  const tasks = React.useMemo(() => data?.adminTasks || [], [data?.adminTasks]);
  const isPollingActive = React.useMemo(() => hasActiveTaskRuns(tasks), [tasks]);

  const filteredTasks = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      const state = resolveAggregateTaskState((task?.runs || []).slice(0, 10));
      if (statusFilter !== "ALL" && state !== statusFilter) return false;
      if (!q) return true;
      const haystack = [task.key, task.name, task.description]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [searchQuery, statusFilter, tasks]);

  const refetch = React.useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) {
      setLoading(true);
    }
    setError(null);

    try {
      const response = await fetch("/api/admin/tasks?limitRuns=10", { cache: "no-store" });
      if (!response.ok) throw new Error(`Admin tasks request failed: ${response.status}`);
      const payload = (await response.json()) as { items?: AdminTaskItem[] };
      setData({ adminTasks: Array.isArray(payload.items) ? payload.items : [] });
    } catch (nextError) {
      if (!opts?.silent) {
        setError(nextError);
      }
    } finally {
      if (!opts?.silent) {
        setLoading(false);
      }
    }
  }, []);

  React.useEffect(() => {
    if (!isPollingActive) return;
    const timer = window.setInterval(() => {
      void refetch({ silent: true });
    }, 3000);
    return () => window.clearInterval(timer);
  }, [isPollingActive, refetch]);

  const copyDetailsToClipboard = async (text: string) => {
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      props.enqueueSnackbar?.("Kopieren ist in dieser Umgebung nicht verfügbar.", {
        variant: "warning",
      });
      return;
    }

    try {
      await navigator.clipboard.writeText(text || "");
      props.enqueueSnackbar?.("Log kopiert.", { variant: "success" });
    } catch (copyError) {
      const message = copyError instanceof Error ? copyError.message : "Unbekannter Fehler";
      props.enqueueSnackbar?.(`Kopieren fehlgeschlagen: ${message}`, { variant: "error" });
    }
  };

  const runSelectedTask = async (taskKey: string, dryRun: boolean) => {
    setRunningTaskKey(taskKey + (dryRun ? ":dry" : ":run"));

    try {
      const result = await mutationRequest<{
        run?: {
          status?: string | null;
          summary?: string | null;
        };
      }>({
        url: "/api/admin-task-actions",
        method: "POST",
        body: {
          action: "run",
          input: {
            taskKey,
            dryRun,
          },
        },
      });

      const run = result?.run;
      const status = run?.status || "UNKNOWN";
      const summary = run?.summary || "";

      if (status === "SUCCESS") {
        const isQueued = summary.toLowerCase().includes("queued");
        props.enqueueSnackbar?.(
          isQueued
            ? `Task ${taskKey} in Warteschlange eingereiht. ${summary}`
            : `Task ${taskKey} abgeschlossen. ${summary}`,
          { variant: isQueued ? "info" : "success" }
        );
      } else {
        props.enqueueSnackbar?.(`Task ${taskKey} fehlgeschlagen. ${summary}`, {
          variant: "error",
        });
      }
    } catch (runError) {
      const message = runError instanceof Error ? runError.message : "Unbekannter Fehler";
      props.enqueueSnackbar?.(`Task ${taskKey} fehlgeschlagen: ${message}`, {
        variant: "error",
      });
    } finally {
      setRunningTaskKey(null);
      await refetch();
    }
  };

  const releaseAllLocksNow = async () => {
    setReleasingLocks(true);

    try {
      const result = await mutationRequest<{ removedJobs?: number }>({
        url: "/api/admin-task-actions",
        method: "POST",
        body: {
          action: "release-locks",
        },
      });
      const removedJobs = Number(result?.removedJobs || 0);
      if (removedJobs > 0) {
        props.enqueueSnackbar?.(
          `${removedJobs} Admin-Job(s) wurden freigegeben und aus der Queue entfernt.`,
          { variant: "success" }
        );
      } else {
        props.enqueueSnackbar?.("Keine Admin-Jobs zum Freigeben/Entfernen gefunden.", {
          variant: "info",
        });
      }
    } catch (releaseError) {
      const message = releaseError instanceof Error ? releaseError.message : "Unbekannter Fehler";
      props.enqueueSnackbar?.(`Locks konnten nicht freigegeben werden: ${message}`, {
        variant: "error",
      });
    } finally {
      setReleasingLocks(false);
      await refetch();
    }
  };

  const toggleTaskExpanded = (key: string) => {
    setExpandedTaskKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <>
      <FormPageShell
        maxWidth={false}
        title="Adminpanel"
        subtitle={`${tasks.length} Hintergrund-Task(s) konfiguriert`}
        busy={loading || releasingLocks}
        headerAction={
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            {isPollingActive ? (
              <Chip size="small" color="info" variant="outlined" label="Live-Status aktiv" />
            ) : null}
            <Tooltip title="Status aktualisieren">
              <span>
                <IconButton
                  size="small"
                  aria-label="Aktualisieren"
                  disabled={loading}
                  onClick={() => void refetch()}
                >
                  <RefreshIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title="Alle Admin-Jobs entsperren und direkt aus der Queue entfernen">
              <span>
                <Button
                  size="small"
                  aria-label="Release Jobs"
                  color="warning"
                  variant="outlined"
                  startIcon={<LockOpenIcon fontSize="small" />}
                  disabled={releasingLocks}
                  onClick={() => setConfirmAction({ type: "release-locks" })}
                >
                  Locks freigeben
                </Button>
              </span>
            </Tooltip>
          </Stack>
        }
      >
        <Stack spacing={2}>
          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={1.5}
            alignItems={{ xs: "stretch", md: "center" }}
            justifyContent="space-between"
          >
            <TextField
              size="small"
              placeholder="Suche nach Task, Key oder Beschreibung..."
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
              {(
                [
                  { value: "ALL", label: `Alle (${tasks.length})`, color: "primary" },
                  { value: "running", label: "Läuft", color: "info" },
                  { value: "success", label: "Erfolgreich", color: "success" },
                  { value: "failed", label: "Fehlgeschlagen", color: "error" },
                ] as const
              ).map((chip) => (
                <Chip
                  key={chip.value}
                  label={chip.label}
                  size="small"
                  clickable
                  color={statusFilter === chip.value ? chip.color : "default"}
                  variant={statusFilter === chip.value ? "filled" : "outlined"}
                  onClick={() =>
                    setStatusFilter((prev) =>
                      prev === chip.value && chip.value !== "ALL" ? "ALL" : chip.value
                    )
                  }
                />
              ))}
            </Stack>
          </Stack>

          {error ? (
            <Alert severity="warning">
              Status konnte nicht aktualisiert werden. Angezeigte Daten sind möglicherweise nicht aktuell.
            </Alert>
          ) : null}

          {loading && tasks.length === 0 ? <AdminListSkeleton count={5} /> : null}

          {!loading && !error && filteredTasks.length === 0 ? (
            <AdminEmptyState
              title="Keine Admin-Jobs gefunden"
              description={
                tasks.length === 0
                  ? "Aktuell sind keine Hintergrund-Tasks registriert."
                  : "Für den aktuellen Filter oder Suchbegriff gibt es keine Treffer."
              }
            />
          ) : null}

          <Stack spacing={1.25}>
            {filteredTasks.map((task) => {
              const taskKey = readTextValue(task?.key);
              const cardKey = String(task?.key || task?.id);
              const isExpanded = Boolean(expandedTaskKeys[cardKey]);
              const runs = (task?.runs || []).slice(0, 10);
              const aggregateState = resolveAggregateTaskState(runs);

              return (
                <Paper
                  key={cardKey}
                  variant="outlined"
                  sx={{
                    borderRadius: "14px",
                    overflow: "hidden",
                    backgroundColor: "background.paper",
                    borderColor: "divider",
                  }}
                >
                  <Box
                    sx={{
                      px: { xs: 1.5, sm: 2 },
                      py: 1.5,
                      display: "flex",
                      flexDirection: { xs: "column", md: "row" },
                      alignItems: { xs: "stretch", md: "center" },
                      justifyContent: "space-between",
                      gap: 1.5,
                    }}
                  >
                    <Box
                      role="button"
                      tabIndex={0}
                      aria-expanded={isExpanded}
                      onClick={() => toggleTaskExpanded(cardKey)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          toggleTaskExpanded(cardKey);
                        }
                      }}
                      sx={{
                        flex: 1,
                        minWidth: 0,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 1.5,
                      }}
                    >
                      <Tooltip title={resolveVisualStateLabel(aggregateState)}>
                        <Box sx={resolveStatusCircleSx(aggregateState)} />
                      </Tooltip>

                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Typography
                            variant="overline"
                            sx={{
                              fontWeight: 600,
                              fontSize: "0.7rem",
                              letterSpacing: "0.12em",
                              color: "text.secondary",
                              lineHeight: 1.4,
                            }}
                          >
                            {taskKey}
                          </Typography>
                          <Chip
                            size="small"
                            variant="outlined"
                            label={resolveVisualStateLabel(aggregateState)}
                            color={
                              aggregateState === "success" || aggregateState === "queued"
                                ? "success"
                                : aggregateState === "failed"
                                  ? "error"
                                  : aggregateState === "running"
                                    ? "info"
                                    : "default"
                            }
                            sx={{ height: 20, fontSize: "0.66rem", fontWeight: 600 }}
                          />
                        </Stack>
                        <Typography
                          variant="subtitle1"
                          sx={{
                            fontWeight: 700,
                            lineHeight: 1.35,
                            mt: 0.25,
                            color: "text.primary",
                            overflowWrap: "anywhere",
                          }}
                        >
                          {task?.name}
                        </Typography>
                        {task?.description ? (
                          <Typography
                            variant="body2"
                            color="text.secondary"
                            sx={{ mt: 0.25, lineHeight: 1.4, overflowWrap: "anywhere" }}
                          >
                            {task.description}
                          </Typography>
                        ) : null}
                      </Box>
                    </Box>

                    <Stack
                      direction="row"
                      spacing={1}
                      alignItems="center"
                      justifyContent={{ xs: "flex-end", md: "flex-end" }}
                      flexWrap="wrap"
                      useFlexGap
                      sx={{ flexShrink: 0 }}
                    >
                      <Button
                        size="small"
                        variant="outlined"
                        aria-label="Dry-Run starten"
                        color="primary"
                        startIcon={<ScienceOutlinedIcon fontSize="small" />}
                        disabled={Boolean(runningTaskKey)}
                        onClick={() => void runSelectedTask(taskKey, true)}
                      >
                        Dry-Run
                      </Button>
                      <Button
                        size="small"
                        variant="contained"
                        aria-label="Live-Run starten"
                        color="primary"
                        startIcon={<PlayArrowOutlined fontSize="small" />}
                        disabled={Boolean(runningTaskKey)}
                        onClick={() =>
                          setConfirmAction({
                            type: "live-run",
                            taskKey,
                            taskName: task?.name || taskKey,
                          })
                        }
                      >
                        Live-Run
                      </Button>

                      <IconButton
                        size="small"
                        aria-label={isExpanded ? "Runs ausblenden" : "Runs anzeigen"}
                        aria-expanded={isExpanded}
                        onClick={() => toggleTaskExpanded(cardKey)}
                        sx={{
                          transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)",
                          transition: "transform 180ms ease",
                        }}
                      >
                        <ExpandMoreIcon />
                      </IconButton>
                    </Stack>
                  </Box>

                  <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                    <Divider />
                    <Box sx={{ p: { xs: 1.5, sm: 2 }, bgcolor: "action.hover" }}>
                      <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
                        Letzte Runs ({runs.length})
                      </Typography>

                      {runs.length === 0 ? (
                        <Typography variant="body2" color="text.secondary">
                          Keine Runs vorhanden.
                        </Typography>
                      ) : (
                        <Stack spacing={0.75}>
                          {runs.map((run) => {
                            const runId = readTextValue(run?.id);
                            const details = trimDetails(run?.details || "");
                            const runVisualState = resolveVisualState(run);

                            return (
                              <Accordion
                                key={runId}
                                disableGutters
                                elevation={0}
                                sx={{
                                  borderRadius: "10px !important",
                                  border: "1px solid",
                                  borderColor: "divider",
                                  backgroundColor: "background.paper",
                                  overflow: "hidden",
                                  "&:before": { display: "none" },
                                }}
                              >
                                <AccordionSummary
                                  expandIcon={<ExpandMoreIcon />}
                                  sx={{
                                    minHeight: 42,
                                    "& .MuiAccordionSummary-content": {
                                      my: 0.75,
                                      width: "100%",
                                      minWidth: 0,
                                    },
                                  }}
                                >
                                  <Stack
                                    direction="row"
                                    spacing={1}
                                    alignItems="center"
                                    sx={{ minWidth: 0, width: "100%", overflow: "hidden" }}
                                  >
                                    <Typography
                                      variant="body2"
                                      sx={{ fontWeight: 600, whiteSpace: "nowrap", flexShrink: 0 }}
                                    >
                                      {formatAdminDateTime(run?.startedAt)}
                                    </Typography>
                                    <Tooltip title={resolveVisualStateLabel(runVisualState)}>
                                      <Box sx={resolveStatusCircleSx(runVisualState)} />
                                    </Tooltip>
                                    <Chip
                                      size="small"
                                      variant="outlined"
                                      sx={{ flexShrink: 0 }}
                                      label={run?.dryRun ? "Dry" : "Live"}
                                    />
                                    {run?.triggeredBy === "cron" ? (
                                      <Chip
                                        size="small"
                                        variant="outlined"
                                        label="Cron"
                                        sx={{ flexShrink: 0, fontStyle: "italic" }}
                                      />
                                    ) : null}
                                    <Typography
                                      variant="body2"
                                      color="text.secondary"
                                      sx={{
                                        minWidth: 0,
                                        whiteSpace: "nowrap",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                      }}
                                    >
                                      {formatRunSummary(run?.summary)}
                                    </Typography>
                                  </Stack>
                                </AccordionSummary>
                                <AccordionDetails sx={{ pt: 0 }}>
                                  <Box
                                    sx={{
                                      p: 1.25,
                                      pt: 4,
                                      maxHeight: 180,
                                      overflow: "auto",
                                      backgroundColor: "action.hover",
                                      borderRadius: 1,
                                      position: "relative",
                                    }}
                                  >
                                    <Tooltip title="Log kopieren">
                                      <IconButton
                                        size="small"
                                        onClick={() => void copyDetailsToClipboard(details.text || "")}
                                        sx={{ position: "absolute", top: 4, right: 4 }}
                                      >
                                        <ContentCopyIcon fontSize="inherit" />
                                      </IconButton>
                                    </Tooltip>
                                    <Box
                                      component="pre"
                                      sx={{
                                        mt: 0,
                                        mb: 0,
                                        fontSize: "0.75rem",
                                        whiteSpace: "pre-wrap",
                                        wordBreak: "break-word",
                                      }}
                                    >
                                      {details.text || "(keine Details)"}
                                    </Box>
                                  </Box>
                                  {details.truncated ? (
                                    <Typography
                                      variant="caption"
                                      color="warning.main"
                                      sx={{ mt: 0.5, display: "block" }}
                                    >
                                      Details wurden im UI gekürzt.
                                    </Typography>
                                  ) : null}
                                </AccordionDetails>
                              </Accordion>
                            );
                          })}
                        </Stack>
                      )}
                    </Box>
                  </Collapse>
                </Paper>
              );
            })}
          </Stack>
        </Stack>
      </FormPageShell>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === "release-locks"
            ? "Admin-Job-Locks freigeben?"
            : `Live-Run starten: ${confirmAction?.taskName}?`
        }
        description={
          confirmAction?.type === "release-locks"
            ? "Alle aktuell gesperrten Admin-Jobs werden entsperrt und aus der Queue entfernt."
            : "Dieser Lauf schreibt Änderungen direkt in die Datenbank (kein Dry-Run)."
        }
        confirmColor={confirmAction?.type === "release-locks" ? "warning" : "primary"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          const action = confirmAction;
          setConfirmAction(null);
          if (!action) return;
          if (action.type === "release-locks") {
            void releaseAllLocksNow();
          } else {
            void runSelectedTask(action.taskKey, false);
          }
        }}
      />
    </>
  );
}

export default function AdminTasks(props: Readonly<AdminTasksProps>) {
  const snackbarBridge = useSnackbarBridge();

  return <AdminTasksPage {...props} {...snackbarBridge} />;
}

function readTextValue(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value).trim();
  return "";
}
