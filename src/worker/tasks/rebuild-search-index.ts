import type { Task } from "graphile-worker";
import { runRebuildSearchIndex } from "../../services/admin-maintenance-service";
import { persistTaskResult } from "../task-results";
import type { RebuildSearchIndexTaskPayload } from "../task-registry";

const task: Task = async (rawPayload, helpers) => {
  const payload = (rawPayload ?? {}) as RebuildSearchIndexTaskPayload;
  const dryRun = Boolean(payload?.dryRun);
  const triggeredBy = (rawPayload as Record<string, unknown>)?._cron ? "cron" : "manual";

  try {
    const report = await runRebuildSearchIndex({ dryRun });
    if (!report) {
      throw new Error("Search index rebuild failed");
    }

    await persistTaskResult(helpers, "rebuild-search-index", {
      status: "SUCCESS",
      triggeredBy,
      dryRun: report.dryRun,
      summary:
        `totalRows=${report.totalRows}, publishers=${report.publisherRows}, ` +
        `series=${report.seriesRows}, issues=${report.issueRows}, dryRun=${report.dryRun}`,
      details: {
        result: report,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await persistTaskResult(helpers, "rebuild-search-index", {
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
