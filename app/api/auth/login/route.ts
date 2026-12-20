import { NextRequest, NextResponse } from "next/server";
import {
  InvalidCredentialsError,
  LoginRateLimitError,
  loginUser,
} from "@/src/lib/server/auth-write";
import { getSessionCookieOptions, SESSION_COOKIE_NAME } from "@/src/lib/server/session";

function extractClientIp(request: NextRequest): string | undefined {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || undefined;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      credentials?: { name?: string; password?: string };
    };

    const user = await loginUser(body.credentials || {}, extractClientIp(request));
    const response = NextResponse.json(
      {
        user: {
          id: user.id,
          userId: user.userId,
          loggedIn: true,
          userName: user.userName,
          canWrite: user.canWrite,
          canAdmin: user.canAdmin,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
    if (user.sessionId) {
      response.cookies.set(SESSION_COOKIE_NAME, user.sessionId, getSessionCookieOptions());
    }
    return response;
  } catch (error) {
    if (error instanceof LoginRateLimitError) {
      return NextResponse.json(
        { error: error.message },
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(error.retryAfterSeconds),
          },
        }
      );
    }

    const status = error instanceof InvalidCredentialsError ? 401 : 400;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Login fehlgeschlagen" },
      { status, headers: { "Cache-Control": "no-store" } }
    );
  }
}
