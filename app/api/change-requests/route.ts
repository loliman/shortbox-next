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
  createIssueChangeRequest,
  discardChangeRequestById,
} from "@/src/lib/server/change-requests-write";
import * as Yup from "yup";

const MAX_CHANGE_REQUEST_BYTES = 100_000;

const changeRequestRateLimiter = createRateLimiter({
  keyPrefix: "change_request_post",
  points: 20,
  duration: 600,
});

const ChangeRequestBodySchema = Yup.object({
  issue: Yup.object().optional(),
  item: Yup.object().optional(),
});

const ChangeRequestIdSchema = Yup.object({
  id: Yup.mixed().optional(),
});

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
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    invalidateChangeRequestsCache();
    return NextResponse.json({ item: result.data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Yup.ValidationError ? error.errors.join(", ") : "Change Request konnte nicht erstellt werden";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireApiAdminSession();
    if (auth.response) return auth.response;

    const rawBody = await request.json();
    const body = await ChangeRequestIdSchema.validate(rawBody, { stripUnknown: true });

    const result = await discardChangeRequestById(body.id);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    invalidateChangeRequestsCache();
    return NextResponse.json({ success: result.data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Yup.ValidationError ? error.errors.join(", ") : "Change Request konnte nicht verworfen werden";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireApiAdminSession();
    if (auth.response) return auth.response;

    const rawBody = await request.json();
    const body = await ChangeRequestIdSchema.validate(rawBody, { stripUnknown: true });

    const result = await acceptChangeRequestById(body.id);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    invalidateChangeRequestsCache();
    invalidateNavigationCache();
    return NextResponse.json({ item: result.data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Yup.ValidationError ? error.errors.join(", ") : "Change Request konnte nicht akzeptiert werden";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
