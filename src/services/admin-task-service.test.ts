import {
  formatRunSummary,
  hasActiveTaskRuns,
  resolveAdminTaskVisualState,
} from "./admin-task-service";

describe("admin-task-service", () => {
  describe("resolveAdminTaskVisualState", () => {
    it("should detect queued and running states from details or summary", () => {
      expect(
        resolveAdminTaskVisualState({
          status: "SUCCESS",
          summary: "Job queued",
          finishedAt: null,
          details: JSON.stringify({ state: "queued" }),
        })
      ).toBe("queued");

      expect(
        resolveAdminTaskVisualState({
          status: "SUCCESS",
          summary: "Job running",
          finishedAt: null,
          details: JSON.stringify({ state: "running" }),
        })
      ).toBe("running");
    });

    it("should detect failed state when summary contains failed > 0", () => {
      expect(
        resolveAdminTaskVisualState({
          status: "SUCCESS",
          summary: "Processed 10, failed=2",
          finishedAt: "2026-12-27T12:00:00Z",
        })
      ).toBe("failed");
    });
  });

  describe("hasActiveTaskRuns", () => {
    it("should return true when any task latest run is queued or running", () => {
      expect(
        hasActiveTaskRuns([
          { key: "cleanup-db", runs: [{ status: "SUCCESS", finishedAt: "2026-12-27T12:00:00Z" }] },
          {
            key: "sync-us-wiki",
            runs: [{ status: "SUCCESS", finishedAt: null, details: '{"state":"running"}' }],
          },
        ])
      ).toBe(true);

      expect(
        hasActiveTaskRuns([
          { key: "cleanup-db", runs: [{ status: "SUCCESS", finishedAt: "2026-12-27T12:00:00Z" }] },
        ])
      ).toBe(false);
    });
  });

  describe("formatRunSummary", () => {
    it("should strip stack trace lines and local file paths from summary", () => {
      const raw = [
        "Invalid prisma.issue.findMany() invocation:",
        "/Users/christian/shortbox/shortbox-next/src/lib/server/us-wiki-sync.ts:123:45",
        "Unknown field wikiPageId",
        "    at async runUsWikiWatchdog (/Users/christian/shortbox/app.ts:10:5)",
      ].join("\n");

      const formatted = formatRunSummary(raw);
      expect(formatted).not.toContain("/Users/christian");
      expect(formatted).not.toContain("at async");
      expect(formatted).toContain("Invalid prisma.issue.findMany() invocation:");
    });
  });
});
