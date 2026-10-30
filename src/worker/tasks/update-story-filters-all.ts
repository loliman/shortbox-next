import type { Task } from "graphile-worker";
import { runUpdateStoryFilters } from "../../services/admin-maintenance-service";
import { persistTaskResult } from "../task-results";
import type { UpdateStoryFiltersTaskPayload } from "../task-registry";

const task: Task = async (rawPayload, helpers) => {
  const payload = (rawPayload ?? {}) as UpdateStoryFiltersTaskPayload;
  const dryRun = Boolean(payload?.dryRun);
  const triggeredBy = (rawPayload as Record<string, unknown>)?._cron ? "cron" : "manual";

  try {
    const report = await runUpdateStoryFilters({
      dryRun,
      batchSize: payload?.batchSize,
    });

    if (!report) {
      throw new Error("Story filter update run failed");
    }

    await persistTaskResult(helpers, "update-story-badges", {
      status: "SUCCESS",
      triggeredBy,
      dryRun: report.dryRun,
      summary: `processed=${report.processed}/${report.issueCount}, batches=${report.batchCount}, dryRun=${report.dryRun}`,
      details: {
        result: report,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await persistTaskResult(helpers, "update-story-badges", {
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
