import { NextResponse } from "next/server";
import { readRandomIssueUrl } from "@/src/lib/read/random-issue-read";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const us = searchParams.get("us") === "true";
    const url = await readRandomIssueUrl(us);
    return NextResponse.json({ url }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { url: null },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
