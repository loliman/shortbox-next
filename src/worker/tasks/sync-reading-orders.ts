import type { Task } from "graphile-worker";
import { runSyncReadingOrders } from "../../services/reading-order-sync-service";
import { persistTaskResult } from "../task-results";
import type { SyncReadingOrdersTaskPayload } from "../task-registry";

const task: Task = async (rawPayload, helpers) => {
  const payload = (rawPayload ?? {}) as SyncReadingOrdersTaskPayload;
  const dryRun = Boolean(payload?.dryRun);
  const triggeredBy = (rawPayload as Record<string, unknown>)?._cron ? "cron" : "manual";

  try {
    const report = await runSyncReadingOrders({ dryRun });

    await persistTaskResult(helpers, "sync-reading-orders", {
      status: "SUCCESS",
      triggeredBy,
      dryRun: report.dryRun,
      summary:
        `arcsFound=${report.arcsFound}, arcsSynced=${report.arcsSynced}, ` +
        `entriesSynced=${report.entriesSynced}, skipped=${report.skippedSingleIssueArcs}, dryRun=${report.dryRun}`,
      details: {
        result: report,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await persistTaskResult(helpers, "sync-reading-orders", {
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
