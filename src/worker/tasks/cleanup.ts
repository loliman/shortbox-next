import { Task } from "graphile-worker";
import { runCleanup } from "../../services/admin-maintenance-service";
import { persistTaskResult } from "../task-results";
import { CleanupTaskPayload } from "../task-registry";

const task: Task = async (rawPayload, helpers) => {
  const payload = (rawPayload ?? {}) as CleanupTaskPayload;
  const dryRun = Boolean(payload?.dryRun);
  const triggeredBy = (rawPayload as Record<string, unknown>)?._cron ? "cron" : "manual";

  try {
    const report = await runCleanup({ dryRun });
    if (!report) {
      throw new Error("Cleanup run failed");
    }

    await persistTaskResult(helpers, "cleanup-db", {
      status: "SUCCESS",
      triggeredBy,
      dryRun: report.dryRun,
      summary: `affected=${report.totalAffected}, stages=${report.stages.length}, dryRun=${report.dryRun}`,
      details: {
        result: report,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await persistTaskResult(helpers, "cleanup-db", {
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
