import { NextRequest, NextResponse } from "next/server";
import { readFilterCount } from "@/src/lib/read/filter-read";
import type { Filter } from "@/src/types/query-data";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { filter?: Filter | null };
    const filter = body?.filter ?? null;
    if (!filter || typeof filter !== "object") {
      return NextResponse.json({ count: null }, { headers: { "Cache-Control": "no-store" } });
    }

    const count = await readFilterCount(filter);
    return NextResponse.json(
      { count: count ?? null },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ count: null }, { headers: { "Cache-Control": "no-store" } });
  }
}
