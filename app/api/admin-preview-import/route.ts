import { NextRequest, NextResponse } from "next/server";
import { requireApiAdminSession } from "@/src/lib/server/guards";
import {
  readActivePreviewImportQueue,
  clearActivePreviewImportQueue,
  readStagedPreviewImport,
  discardStagedPreviewImport,
} from "@/src/lib/server/preview-import-session";
import { runCheckPaniniPreviewPipeline } from "@/src/services/preview-auto-pipeline";
import { commitStagedPreviewImport } from "@/src/services/preview-batch-commit";
import {
  setStagedPreviewDraftsSelection,
  toggleStagedPreviewDraftSelection,
  updateStagedPreviewDraftValues,
  stageUploadedPreviewPdf,
} from "@/src/services/preview-batch-import";
import type { PreviewImportDraft } from "@/src/types/preview-import";

export async function GET() {
  const auth = await requireApiAdminSession();
  if (auth.response) return auth.response;

  const staged = await readStagedPreviewImport();
  const queue = await readActivePreviewImportQueue();

  return NextResponse.json(
    { staged, queue: queue?.queue ?? null },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAdminSession();
  if (auth.response) return auth.response;

  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    const body = (await request.json().catch(() => ({}))) as {
      action?: "trigger-check" | "commit" | "complete" | "discard" | "toggle-draft" | "set-selection" | "update-draft";
      force?: boolean;
      approvedDraftIds?: string[];
      draftId?: string;
      draftIds?: string[];
      selected?: boolean;
      values?: Partial<PreviewImportDraft["values"]>;
    };

    if (body.action === "trigger-check") {
      try {
        const result = await runCheckPaniniPreviewPipeline({ force: body.force });
        return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
      } catch (error) {
        return NextResponse.json(
          { error: error instanceof Error ? error.message : "Prüfung fehlgeschlagen" },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    if (body.action === "commit") {
      try {
        const result = await commitStagedPreviewImport(body.approvedDraftIds);
        return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
      } catch (error) {
        return NextResponse.json(
          { error: error instanceof Error ? error.message : "Import fehlgeschlagen" },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    if (body.action === "complete" || body.action === "discard") {
      await discardStagedPreviewImport();
      await clearActivePreviewImportQueue();
      return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
    }

    if (body.action === "toggle-draft" && body.draftId) {
      const staged = await toggleStagedPreviewDraftSelection(body.draftId, body.selected);
      if (!staged) {
        return NextResponse.json({ error: "Kein Import gefunden" }, { status: 404 });
      }
      return NextResponse.json({ staged }, { headers: { "Cache-Control": "no-store" } });
    }

    if (body.action === "set-selection" && Array.isArray(body.draftIds)) {
      const staged = await setStagedPreviewDraftsSelection(body.draftIds, Boolean(body.selected));
      if (!staged) {
        return NextResponse.json({ error: "Kein Import gefunden" }, { status: 404 });
      }
      return NextResponse.json({ staged }, { headers: { "Cache-Control": "no-store" } });
    }

    if (body.action === "update-draft" && body.draftId && body.values) {
      const result = await updateStagedPreviewDraftValues(body.draftId, body.values);
      if ("error" in result) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
    }

    return NextResponse.json({ error: "Unbekannte Aktion" }, { status: 400 });
  }

  // Fallback: File upload via FormData
  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Bitte eine PDF-Datei hochladen" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
    return NextResponse.json(
      { error: "Es werden nur PDF-Dateien unterstützt" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const buffer = await file.arrayBuffer();
    const staged = await stageUploadedPreviewPdf(file.name, buffer);

    return NextResponse.json(
      { staged },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "PDF konnte nicht importiert werden" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function DELETE() {
  const auth = await requireApiAdminSession();
  if (auth.response) return auth.response;

  await discardStagedPreviewImport();
  await clearActivePreviewImportQueue();

  return NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } }
  );
}
