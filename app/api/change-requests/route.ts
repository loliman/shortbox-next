import { NextRequest, NextResponse } from "next/server";
import { requireApiAdminSession } from "@/src/lib/server/guards";
import {
  asRateLimiterRes,
  createRateLimiter,
  extractClientIp,
  toRetryAfterSeconds,
} from "@/src/lib/server/rate-limit";
import {
  invalidateChangeRequestsCache,
  invalidateNavigationCache,
} from "@/src/lib/server/revalidate";
import {
  acceptChangeRequestById,
  acceptChangeRequestsBulk,
  createIssueChangeRequest,
  discardChangeRequestById,
  discardChangeRequestsBulk,
} from "@/src/lib/server/change-requests-write";
import { readChangeRequestsPage } from "@/src/lib/read/change-requests-read";
import type { ChangeRequestFilterCategory } from "@/src/services/change-request-service";
import * as Yup from "yup";

const MAX_CHANGE_REQUEST_BYTES = 100_000;

const changeRequestRateLimiter = createRateLimiter({
  keyPrefix: "change_request_post",
  points: 20,
  duration: 600,
});

const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  value === undefined || (Boolean(value) && typeof value === "object" && !Array.isArray(value));

const ChangeRequestBodySchema = Yup.object({
  issue: Yup.mixed<Record<string, unknown>>()
    .test("is-object", "issue muss ein Objekt sein", isPlainRecord)
    .optional(),
  item: Yup.mixed<Record<string, unknown>>()
    .test("is-object", "item muss ein Objekt sein", isPlainRecord)
    .optional(),
  note: Yup.string().max(2000).optional(),
});

const ChangeRequestActionSchema = Yup.object({
  id: Yup.mixed().optional(),
  ids: Yup.array().of(Yup.mixed()).optional(),
  category: Yup.string()
    .oneOf(["all", "user_report", "wiki_renamed", "wiki_content_changed", "wiki_missing"])
    .optional(),
});

export async function GET(request: NextRequest) {
  const auth = await requireApiAdminSession();
  if (auth.response) return auth.response;

  const { searchParams } = new URL(request.url);
  try {
    const result = await readChangeRequestsPage({
      category: searchParams.get("category"),
      search: searchParams.get("search"),
      order: searchParams.get("order"),
      direction: searchParams.get("direction"),
      page: Number(searchParams.get("page") || 1),
      pageSize: Number(searchParams.get("pageSize") || 25),
    });

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      {
        items: [],
        totalCount: 0,
        filteredCount: 0,
        page: 1,
        pageSize: 25,
        counts: {
          all: 0,
          user_report: 0,
          wiki_renamed: 0,
          wiki_content_changed: 0,
          wiki_missing: 0,
        },
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const clientIp = extractClientIp(request);
    try {
      await changeRequestRateLimiter.consume(clientIp, 1);
    } catch (error) {
      const rateLimitError = asRateLimiterRes(error);
      const headers: Record<string, string> = { "Cache-Control": "no-store" };
      if (rateLimitError) {
        headers["Retry-After"] = String(toRetryAfterSeconds(rateLimitError.msBeforeNext));
      }
      return NextResponse.json(
        { error: "Zu viele Änderungsanträge. Bitte versuche es später erneut." },
        { status: 429, headers }
      );
    }

    const rawText = await request.text();
    if (rawText.length > MAX_CHANGE_REQUEST_BYTES) {
      return NextResponse.json(
        { error: "Payload ist zu groß" },
        { status: 413, headers: { "Cache-Control": "no-store" } }
      );
    }

    const rawBody = JSON.parse(rawText) as unknown;
    const body = await ChangeRequestBodySchema.validate(rawBody, { stripUnknown: true });

    const result = await createIssueChangeRequest({
      issue: (body.issue || undefined) as Record<string, unknown> | undefined,
      item: (body.item || undefined) as Record<string, unknown> | undefined,
      note: body.note,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    invalidateChangeRequestsCache();
    return NextResponse.json({ item: result.data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message =
      error instanceof Yup.ValidationError
        ? error.errors.join(", ")
        : "Change Request konnte nicht erstellt werden";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireApiAdminSession();
    if (auth.response) return auth.response;

    const rawBody = await request.json();
    const body = await ChangeRequestActionSchema.validate(rawBody, { stripUnknown: true });

    if (body.ids || body.category) {
      const bulkResult = await discardChangeRequestsBulk({
        ids: body.ids,
        category: body.category as ChangeRequestFilterCategory | undefined,
      });
      if (!bulkResult.success) {
        return NextResponse.json({ error: bulkResult.error }, { status: 400 });
      }
      invalidateChangeRequestsCache();
      return NextResponse.json(bulkResult.data, { headers: { "Cache-Control": "no-store" } });
    }

    const result = await discardChangeRequestById(body.id);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    invalidateChangeRequestsCache();
    return NextResponse.json({ success: result.data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message =
      error instanceof Yup.ValidationError
        ? error.errors.join(", ")
        : "Change Request konnte nicht verworfen werden";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireApiAdminSession();
    if (auth.response) return auth.response;

    const rawBody = await request.json();
    const body = await ChangeRequestActionSchema.validate(rawBody, { stripUnknown: true });

    if (body.ids || body.category) {
      const bulkResult = await acceptChangeRequestsBulk({
        ids: body.ids,
        category: body.category as ChangeRequestFilterCategory | undefined,
      });
      if (!bulkResult.success) {
        return NextResponse.json({ error: bulkResult.error }, { status: 400 });
      }
      invalidateChangeRequestsCache();
      invalidateNavigationCache();
      return NextResponse.json(bulkResult.data, { headers: { "Cache-Control": "no-store" } });
    }

    const result = await acceptChangeRequestById(body.id);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    invalidateChangeRequestsCache();
    invalidateNavigationCache();
    const issueUrl =
      result.data && typeof result.data === "object" && "issueUrl" in result.data
        ? (result.data as { issueUrl?: string | null }).issueUrl ?? null
        : null;
    return NextResponse.json({ item: result.data, issueUrl }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message =
      error instanceof Yup.ValidationError
        ? error.errors.join(", ")
        : "Change Request konnte nicht akzeptiert werden";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
