import type { Task } from "graphile-worker";
import { runUsWikiWatchdog } from "../../services/us-wiki-watchdog-service";
import { persistTaskResult } from "../task-results";
import type { SyncUsWikiTaskPayload } from "../task-registry";

const task: Task = async (rawPayload, helpers) => {
  const payload = (rawPayload ?? {}) as SyncUsWikiTaskPayload;
  const dryRun = Boolean(payload?.dryRun);
  const batchSize = typeof payload?.batchSize === "number" ? payload.batchSize : undefined;
  const triggeredBy = (rawPayload as Record<string, unknown>)?._cron ? "cron" : "manual";

  try {
    const report = await runUsWikiWatchdog({ dryRun, batchSize });

    await persistTaskResult(helpers, "sync-us-wiki", {
      status: "SUCCESS",
      triggeredBy,
      dryRun: report.dryRun,
      summary:
        `backfilled(series=${report.seriesBackfilled}, issues=${report.issuesBackfilled}), ` +
        `checked(series=${report.seriesChecked}, issues=${report.issuesChecked}), ` +
        `renamed=${report.renamedCount}, changed=${report.contentChangedCount}, missing=${report.missingCount}, ` +
        `duplicates(series=${report.duplicateSeries.length}, issues=${report.duplicateIssues.length}), ` +
        `changeRequests=${report.changeRequestsCreated}, dryRun=${report.dryRun}`,
      details: {
        result: report,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await persistTaskResult(helpers, "sync-us-wiki", {
      status: "FAILED",
      triggeredBy,
      dryRun,
      summary: message,
      details: {
        result: error instanceof Error ? error.stack || error.message : message,
      },
    });
    throw error;
  }
};

export default task;
