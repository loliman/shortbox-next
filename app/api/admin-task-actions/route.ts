import { NextRequest, NextResponse } from "next/server";
import {
  releaseAdminTaskLocks,
  scheduleAdminTaskRun,
} from "@/src/lib/server/admin-task-actions-write";
import { requireApiAdminSession } from "@/src/lib/server/guards";
import { isAdminTaskName } from "@/src/worker/task-registry";
import * as Yup from "yup";

const AdminTaskBodySchema = Yup.object({
  action: Yup.string().oneOf(["run", "release-locks"]).optional(),
  input: Yup.object({
    taskKey: Yup.string().optional(),
    dryRun: Yup.boolean().optional(),
  }).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const auth = await requireApiAdminSession();
    if (auth.response) return auth.response;

    const rawBody = await request.json();
    const body = await AdminTaskBodySchema.validate(rawBody, { stripUnknown: true });

    if (body.action === "release-locks") {
      const result = await releaseAdminTaskLocks();
      return NextResponse.json(result, {
        headers: { "Cache-Control": "no-store" },
      });
    }

    const taskKey = typeof body.input?.taskKey === "string" ? body.input.taskKey.trim() : "";
    if (!isAdminTaskName(taskKey)) {
      return NextResponse.json({ error: `Unknown admin task: ${taskKey}` }, { status: 400 });
    }

    const run = await scheduleAdminTaskRun({
      taskKey,
      dryRun: Boolean(body.input?.dryRun),
    });

    return NextResponse.json(
      { run },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const message =
      error instanceof Yup.ValidationError
        ? error.errors.join(", ")
        : "Admin-Task-Aktion fehlgeschlagen";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
