import { runCheckPaniniPreviewPipeline } from "./preview-auto-pipeline";
import { fetchLatestPreviewInfo } from "./preview-feed-watcher";
import { readStagedPreviewImport, saveStagedPreviewImport } from "../lib/server/preview-import-session";
import { buildStagedPreviewImport, syncStagedImportWithDatabase } from "./preview-batch-import";
import { parsePreviewImportQueue } from "./preview-import-parser";
import type { StagedPreviewImport } from "../types/preview-import";

jest.mock("./preview-feed-watcher");
jest.mock("../lib/server/preview-import-session");
jest.mock("../lib/server/pdf-text-extract", () => ({
  extractTextFromPdfBuffer: jest.fn().mockResolvedValue("PDF text"),
}));
jest.mock("../lib/server/pdf-layout-extract", () => ({
  extractPdfLayoutFromBuffer: jest.fn().mockResolvedValue([]),
}));
jest.mock("./preview-import-parser");
jest.mock("./preview-batch-import");
jest.mock("../lib/read/preview-import-read", () => ({
  readDeSeriesByTitle: jest.fn(),
  readUsSeriesByTitle: jest.fn(),
  findDeSeriesForBatchImport: jest.fn(),
  checkDeIssueExists: jest.fn(),
}));

describe("preview-auto-pipeline", () => {
  const mockFetchLatest = fetchLatestPreviewInfo as jest.MockedFunction<typeof fetchLatestPreviewInfo>;
  const mockReadStaged = readStagedPreviewImport as jest.MockedFunction<typeof readStagedPreviewImport>;
  const mockSaveStaged = saveStagedPreviewImport as jest.MockedFunction<typeof saveStagedPreviewImport>;
  const mockParseQueue = parsePreviewImportQueue as jest.MockedFunction<typeof parsePreviewImportQueue>;
  const mockBuildStaged = buildStagedPreviewImport as jest.MockedFunction<typeof buildStagedPreviewImport>;
  const mockSyncStaged = syncStagedImportWithDatabase as jest.MockedFunction<typeof syncStagedImportWithDatabase>;

  const baseStaged = (overrides?: Partial<StagedPreviewImport>): StagedPreviewImport => ({
    id: "pv-123",
    previewNumber: 123,
    title: "Panini Vorschau 123",
    fileName: "Panini-Vorschau-123.pdf",
    status: "DISCARDED",
    createdAt: "2026-09-13T00:00:00.000Z",
    updatedAt: "2026-09-13T00:00:00.000Z",
    totalDrafts: 0,
    inScopeDrafts: 0,
    readyCount: 0,
    newSeriesCount: 0,
    duplicateCount: 0,
    drafts: [],
    ...overrides,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetchLatest.mockResolvedValue({
      previewNumber: 123,
      title: "Panini Vorschau 123",
      pdfUrl: "https://example.com/pv-123.pdf",
    });
  });

  it("should_skipAlreadyProcessedPreview_when_stagedStatusIsDiscarded", async () => {
    mockReadStaged.mockResolvedValue(baseStaged({ previewNumber: 123, status: "DISCARDED" }));

    const result = await runCheckPaniniPreviewPipeline();

    expect(result.action).toBe("SKIPPED_ALREADY_EXISTS");
    expect(mockSyncStaged).not.toHaveBeenCalled();
    expect(mockSaveStaged).not.toHaveBeenCalled();
    expect(mockBuildStaged).not.toHaveBeenCalled();
  });

  it("should_skipAlreadyProcessedPreview_when_stagedStatusIsCommitted", async () => {
    mockReadStaged.mockResolvedValue(baseStaged({ previewNumber: 123, status: "COMMITTED" }));

    const result = await runCheckPaniniPreviewPipeline();

    expect(result.action).toBe("SKIPPED_ALREADY_EXISTS");
    expect(mockSyncStaged).not.toHaveBeenCalled();
    expect(mockSaveStaged).not.toHaveBeenCalled();
    expect(mockBuildStaged).not.toHaveBeenCalled();
  });

  it("should_stageNewPreview_when_feedHasHigherPreviewNumber", async () => {
    mockReadStaged.mockResolvedValue(baseStaged({ previewNumber: 122, status: "DISCARDED" }));

    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(8),
    });
    const originalFetch = global.fetch;
    global.fetch = fetchMock as unknown as typeof fetch;

    const newStaged = baseStaged({ previewNumber: 123, status: "PENDING_REVIEW", inScopeDrafts: 5 });
    mockParseQueue.mockResolvedValue({
      id: "q-123",
      fileName: "Panini-Vorschau-123.pdf",
      createdAt: "2026-09-13T00:00:00.000Z",
      updatedAt: "2026-09-13T00:00:00.000Z",
      drafts: [],
    });
    mockBuildStaged.mockResolvedValue(newStaged);

    try {
      const result = await runCheckPaniniPreviewPipeline();

      expect(result.action).toBe("STAGED_NEW_PREVIEW");
      expect(result.staged?.previewNumber).toBe(123);
      expect(mockSaveStaged).toHaveBeenCalledWith(newStaged);
    } finally {
      global.fetch = originalFetch;
    }
  });
});
