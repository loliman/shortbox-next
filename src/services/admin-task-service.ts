export type AdminTaskVisualState = "queued" | "running" | "success" | "failed" | "missing";

export interface AdminTaskRunLike {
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
}

export interface AdminTaskItemLike {
  id?: string | number;
  key?: string;
  name?: string;
  description?: string;
  runs?: AdminTaskRunLike[];
}

export function getWorkerStateFromDetails(details?: string | null): string | null {
  if (!details) return null;
  try {
    const parsed = JSON.parse(details) as { state?: unknown };
    return typeof parsed.state === "string" ? parsed.state : null;
  } catch {
    return null;
  }
}

export function hasFailedItemsInSummary(summary: string): boolean {
  const match = /failed\s*=\s*(\d+)/i.exec(summary);
  if (!match) return false;
  const failedCount = Number(match[1]);
  return Number.isFinite(failedCount) && failedCount > 0;
}

export function resolveAdminTaskVisualState(
  run: AdminTaskRunLike | null | undefined
): AdminTaskVisualState {
  if (!run) return "missing";

  const summary = (run.summary ?? "").toLowerCase();
  const workerState = getWorkerStateFromDetails(run.details);
  const isQueued = workerState === "queued" || summary.includes("queued");
  const isRunning = workerState === "running" || summary.includes("running");
  const isPending = !run.finishedAt || isQueued || isRunning;

  if (isPending) {
    if (isRunning) return "running";
    if (isQueued) return "queued";
  }

  if (hasFailedItemsInSummary(summary)) return "failed";
  if (run.status === "FAILED" || workerState === "failed-awaiting-retry") return "failed";
  if (run.status === "SUCCESS") return "success";
  return "missing";
}

export function hasActiveTaskRuns(tasks: AdminTaskItemLike[]): boolean {
  return tasks.some((task) => {
    const latestRun = task.runs?.find(Boolean);
    const state = resolveAdminTaskVisualState(latestRun);
    return state === "queued" || state === "running";
  });
}

export function formatRunSummary(summary?: string | null): string {
  if (!summary) return "";
  const lines = summary
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("at "));

  if (lines.length === 0) return summary.trim();

  // Strip local filesystem paths like /Users/name/... from one-line summary
  const cleaned = lines
    .filter((line) => !/^\/\S+\.(ts|tsx|js|mjs|cjs)(:\d+)?/.test(line))
    .slice(0, 2)
    .join(" — ");

  if (cleaned.length <= 220) return cleaned;
  return `${cleaned.slice(0, 217)}...`;
}
