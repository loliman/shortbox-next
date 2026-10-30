import "server-only";

import { Prisma } from "@prisma/client";
import { prisma } from "../prisma/client";
import { Result, success, failure } from "@/src/types/result";
import { readAdminTaskJobViews, readLockedAdminTaskWorkers } from "../read/admin-task-actions-read";
import { getWorkerUtils } from "../worker-utils";
import {
  ADMIN_TASK_DEFINITION_BY_NAME,
  ADMIN_TASK_DEFINITIONS,
  type AdminTaskName,
  type AdminTaskPayloads,
} from "../../worker/task-registry";

type QueueAdminTaskResultInput = {
  jobId: string;
  taskKey: string;
  dryRun: boolean;
};

export async function queueAdminTaskResult(input: QueueAdminTaskResultInput): Promise<Result<number>> {
  try {
    const { jobId, taskKey, dryRun } = input;

    const count = await prisma.$executeRaw(Prisma.sql`
      INSERT INTO shortbox.admin_task_result (job_id, task_identifier, result_json, created_at)
      VALUES (
        ${jobId},
        ${taskKey},
        ${JSON.stringify({
          status: "SUCCESS",
          dryRun,
          summary: "Job queued",
          details: {
            state: "queued",
            attempts: 0,
            maxAttempts: 1,
            lastError: null,
          },
        })},
        NOW()
      )
      ON CONFLICT (job_id)
      DO UPDATE SET
        task_identifier = EXCLUDED.task_identifier,
        result_json = EXCLUDED.result_json,
        created_at = EXCLUDED.created_at
    `);
    
    return success(count);
  } catch (error) {
    return failure(error as Error);
  }
}

export async function releaseAdminTaskLocks(): Promise<{ removedJobs: number }> {
  const taskNames = ADMIN_TASK_DEFINITIONS.map((task) => task.name);
  const lockedWorkers = await readLockedAdminTaskWorkers(taskNames);

  const workerIds = lockedWorkers
    .map((row) => readTextValue(row.locked_by))
    .filter((workerId) => workerId.length > 0);

  const workerUtils = await getWorkerUtils();
  if (workerIds.length > 0) {
    await workerUtils.forceUnlockWorkers(workerIds);
  }

  const jobRows = await readAdminTaskJobViews(taskNames);
  const jobIds = jobRows.map((row) => String(row.id)).filter((jobId) => jobId.length > 0);
  let removedJobs = 0;
  if (jobIds.length > 0) {
    const completed = await workerUtils.completeJobs(jobIds);
    removedJobs = completed.length;
  }

  return { removedJobs };
}

export async function scheduleAdminTaskRun(input: {
  taskKey: AdminTaskName;
  dryRun?: boolean;
}) {
  const dryRun = Boolean(input.dryRun);
  const payload: AdminTaskPayloads[AdminTaskName] = { dryRun };

  const workerUtils = await getWorkerUtils();
  const job = await workerUtils.addJob(input.taskKey, payload, { maxAttempts: 1 });
  const now = new Date().toISOString();
  const queuedDetails = {
    state: "queued",
    attempts: 0,
    maxAttempts: 1,
    lastError: null,
  };

  const queueRes = await queueAdminTaskResult({
    jobId: String(job.id),
    taskKey: input.taskKey,
    dryRun: Boolean(payload.dryRun),
  });

  if (!queueRes.success) {
    console.error("Failed to queue tracking result:", queueRes.error);
  }

  return {
    id: String(job.id),
    taskKey: input.taskKey,
    taskName: ADMIN_TASK_DEFINITION_BY_NAME[input.taskKey].label,
    startedAt: now,
    finishedAt: null,
    dryRun,
    status: "SUCCESS" as const,
    summary: `Job queued (${job.id})`,
    details: JSON.stringify({ payload, ...queuedDetails }, null, 2),
  };
}

function readTextValue(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value).trim();
  return "";
}
