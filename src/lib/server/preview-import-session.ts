import "server-only";

import { prisma } from "../prisma/client";
import { findCurrentDraft, findPreviousSkippedDraftIndex } from "./preview-import-session-shared";
import { readServerSession } from "./session";
import type { ActivePreviewImportQueue, PreviewImportQueue, StagedPreviewImport } from "../../types/preview-import";

type SessionPayload = {
  previewImportQueue?: PreviewImportQueue | null;
  [key: string]: unknown;
};

function nowIso() {
  return new Date().toISOString();
}

function toSessionPayload(data: string | null | undefined): SessionPayload {
  if (!data) return {};

  try {
    const parsed = JSON.parse(data) as SessionPayload;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function readUserQueueSessionKey() {
  const session = await readServerSession();
  if (!session?.userId) return null;
  return `usr-q-${session.userId}`;
}

async function readSessionPayload() {
  const sid = await readUserQueueSessionKey();
  if (!sid) return { sid: "", payload: {} as SessionPayload };

  const session = await prisma.session.findUnique({
    where: { sid },
    select: { data: true },
  });

  return {
    sid,
    payload: toSessionPayload(session?.data),
  };
}

async function writeSessionPayload(sid: string, payload: SessionPayload) {
  const timestamp = new Date();
  await prisma.session.upsert({
    where: { sid },
    create: {
      sid,
      data: JSON.stringify(payload),
      createdAt: timestamp,
      updatedAt: timestamp,
      expires: null,
    },
    update: {
      data: JSON.stringify(payload),
      updatedAt: timestamp,
    },
  });
}

export async function readActivePreviewImportQueue(): Promise<ActivePreviewImportQueue | null> {
  const { payload } = await readSessionPayload();
  const queue = payload.previewImportQueue;
  if (!queue) return null;

  const current = findCurrentDraft(queue);
  if (!current) return null;

  return {
    queue,
    currentDraft: current.draft,
    currentDraftIndex: current.index,
    totalDraftCount: queue.drafts.length,
    canGoBack: findPreviousSkippedDraftIndex(queue) >= 0,
  };
}

export async function replaceActivePreviewImportQueue(queue: PreviewImportQueue) {
  const { sid, payload } = await readSessionPayload();
  if (!sid) throw new Error("Keine aktive Admin-Session gefunden");

  await writeSessionPayload(sid, {
    ...payload,
    previewImportQueue: queue,
  });
}

export async function clearActivePreviewImportQueue() {
  const { sid, payload } = await readSessionPayload();
  if (!sid) return;

  const nextPayload = { ...payload };
  delete nextPayload.previewImportQueue;
  await writeSessionPayload(sid, nextPayload);
}

export async function hasActivePreviewImportQueue() {
  return Boolean(await readActivePreviewImportQueue());
}

export async function advanceActivePreviewImportQueue(
  action: "created" | "skipped",
  draftId: string,
  createdIssueId?: string
) {
  const activeQueue = await readActivePreviewImportQueue();
  if (!activeQueue) throw new Error("Keine aktive Import-Queue gefunden");
  if (activeQueue.currentDraft.id !== draftId) {
    throw new Error("Nur der aktuelle Draft kann weitergeschaltet werden");
  }

  const nextDrafts = activeQueue.queue.drafts.map((draft) => {
    if (draft.id !== draftId) return draft;

    return {
      ...draft,
      status: action,
      createdIssueId: action === "created" ? createdIssueId : undefined,
    };
  });

  const nextQueue: PreviewImportQueue = {
    ...activeQueue.queue,
    drafts: nextDrafts,
    updatedAt: nowIso(),
  };

  if (!findCurrentDraft(nextQueue)) {
    await clearActivePreviewImportQueue();
    return null;
  }

  await replaceActivePreviewImportQueue(nextQueue);
  return readActivePreviewImportQueue();
}

export async function rewindActivePreviewImportQueue() {
  const activeQueue = await readActivePreviewImportQueue();
  if (!activeQueue) throw new Error("Keine aktive Import-Queue gefunden");

  const previousSkippedDraftIndex = findPreviousSkippedDraftIndex(activeQueue.queue);
  if (previousSkippedDraftIndex < 0) {
    throw new Error("Es gibt keinen vorherigen übersprungenen Draft");
  }

  const previousDraft = activeQueue.queue.drafts[previousSkippedDraftIndex];
  if (!previousDraft) {
    throw new Error("Der vorherige Draft konnte nicht gefunden werden");
  }

  const nextDrafts = activeQueue.queue.drafts.map((draft, index) =>
    index === previousSkippedDraftIndex
      ? {
          ...draft,
          status: "pending" as const,
        }
      : draft
  );

  const nextQueue: PreviewImportQueue = {
    ...activeQueue.queue,
    drafts: nextDrafts,
    updatedAt: nowIso(),
  };

  await replaceActivePreviewImportQueue(nextQueue);
  return readActivePreviewImportQueue();
}

export async function skipUntilInActivePreviewImportQueue(
  currentDraftId: string,
  targetDraftId: string
) {
  const activeQueue = await readActivePreviewImportQueue();
  if (!activeQueue) throw new Error("Keine aktive Import-Queue gefunden");

  const drafts = activeQueue.queue.drafts;
  const currentIndex = drafts.findIndex((d) => d.id === currentDraftId);
  const targetIndex = drafts.findIndex((d) => d.id === targetDraftId);

  if (currentIndex < 0) {
    throw new Error("Aktueller Draft wurde nicht gefunden");
  }
  if (targetIndex < 0) {
    throw new Error("Ziel-Draft wurde nicht gefunden");
  }
  if (targetIndex <= currentIndex) {
    throw new Error("Man kann nur vorwärts springen");
  }

  const nextDrafts = drafts.map((draft, idx) => {
    if (idx >= currentIndex && idx < targetIndex) {
      return {
        ...draft,
        status: "skipped" as const,
      };
    }
    return draft;
  });

  const nextQueue: PreviewImportQueue = {
    ...activeQueue.queue,
    drafts: nextDrafts,
    updatedAt: nowIso(),
  };

  await replaceActivePreviewImportQueue(nextQueue);
  return readActivePreviewImportQueue();
}

const SYSTEM_STAGED_IMPORT_KEY = "system-pv-staged-import";

export async function readStagedPreviewImport(): Promise<StagedPreviewImport | null> {
  const session = await prisma.session.findUnique({
    where: { sid: SYSTEM_STAGED_IMPORT_KEY },
    select: { data: true },
  });
  if (!session?.data) return null;
  try {
    const parsed = JSON.parse(session.data) as { staged?: StagedPreviewImport | null };
    return parsed.staged ?? null;
  } catch {
    return null;
  }
}

export async function saveStagedPreviewImport(staged: StagedPreviewImport): Promise<void> {
  const timestamp = new Date();
  await prisma.session.upsert({
    where: { sid: SYSTEM_STAGED_IMPORT_KEY },
    create: {
      sid: SYSTEM_STAGED_IMPORT_KEY,
      data: JSON.stringify({ staged }),
      createdAt: timestamp,
      updatedAt: timestamp,
      expires: null,
    },
    update: {
      data: JSON.stringify({ staged }),
      updatedAt: timestamp,
    },
  });
}

export async function discardStagedPreviewImport(): Promise<void> {
  const existing = await readStagedPreviewImport();
  if (!existing) return;

  await saveStagedPreviewImport({
    ...existing,
    status: "DISCARDED",
    updatedAt: nowIso(),
    drafts: [],
  });
}

export async function clearStagedPreviewImport(): Promise<void> {
  await prisma.session.deleteMany({
    where: { sid: SYSTEM_STAGED_IMPORT_KEY },
  });
}
