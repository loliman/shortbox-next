import {
  buildStagedPreviewImport,
  syncStagedImportWithDatabase,
  type PreviewSeriesIssueMatcher,
} from "./preview-batch-import";
import type { PreviewImportQueue } from "../types/preview-import";

describe("preview-batch-import", () => {
  const mockMatcher: PreviewSeriesIssueMatcher = {
    findDeSeries: async (title: string) => {
      if (title.toLowerCase().includes("spider-man")) {
        return { id: 101, title: "Spider-Man (2025)", volume: 1, publisherName: "Panini - Marvel & Icon" };
      }
      return null;
    },
    issueExists: async (seriesId: string | number, number: string) => {
      return seriesId === 101 && number === "10";
    },
  };

  it("should_stageDraftsWithCorrectStatus_when_draftsClassified", async () => {
    const queue: PreviewImportQueue = {
      id: "q-1",
      fileName: "pv123.pdf",
      createdAt: "2026-09-13T00:00:00.000Z",
      updatedAt: "2026-09-13T00:00:00.000Z",
      drafts: [
        // 1. Existing series, new issue -> READY
        {
          id: "d-1",
          sourceTitle: "SPIDER-MAN 11",
          issueCode: "DAMSM011",
          status: "pending",
          warnings: [],
          values: {
            title: "Spider-Man",
            series: { title: "Spider-Man", volume: 1, publisher: { name: "Panini", us: false } },
            number: "11",
            variant: "",
            cover: null,
            format: "Heft",
            releasedate: "2026-10-13",
            price: "5,99",
            individuals: [],
            addinfo: "",
            stories: [{ parent: { issue: { series: { title: "Amazing Spider-Man (2025)" }, number: "21" } } }],
            bundleItems: [],
            copyBatch: { enabled: false, count: 1, prefix: "" },
          },
        },
        // 2. Existing series, existing issue -> DUPLICATE
        {
          id: "d-2",
          sourceTitle: "SPIDER-MAN 10",
          issueCode: "DAMSM010",
          status: "pending",
          warnings: [],
          values: {
            title: "Spider-Man",
            series: { title: "Spider-Man", volume: 1, publisher: { name: "Panini", us: false } },
            number: "10",
            variant: "",
            cover: null,
            format: "Heft",
            releasedate: "2026-09-15",
            price: "5,99",
            individuals: [],
            addinfo: "",
            stories: [],
            bundleItems: [],
            copyBatch: { enabled: false, count: 1, prefix: "" },
          },
        },
        // 3. Brand new series -> NEW_SERIES
        {
          id: "d-3",
          sourceTitle: "WADE WILSON: DEADPOOL 1",
          issueCode: "DWWDP001",
          status: "pending",
          warnings: [],
          values: {
            title: "Wade Wilson: Deadpool",
            series: { title: "Wade Wilson: Deadpool", volume: 1, publisher: { name: "Panini", us: false } },
            number: "1",
            variant: "",
            cover: null,
            format: "Heft",
            releasedate: "2026-12-22",
            price: "4,99",
            individuals: [],
            addinfo: "",
            stories: [{ parent: { issue: { series: { title: "Wade Wilson: Deadpool (2026)" }, number: "1" } } }],
            bundleItems: [],
            copyBatch: { enabled: false, count: 1, prefix: "" },
          },
        },
        // 4. DC item -> out of scope
        {
          id: "d-4",
          sourceTitle: "ABSOLUTE BATMAN 6",
          issueCode: "DABSBA006",
          status: "pending",
          warnings: [],
          values: {
            title: "Absolute Batman",
            series: { title: "Absolute Batman", volume: 1, publisher: { name: "Panini", us: false } },
            number: "6",
            variant: "",
            cover: null,
            format: "Softcover",
            releasedate: "2026-10-06",
            price: "9,99",
            individuals: [],
            addinfo: "",
            stories: [],
            bundleItems: [],
            copyBatch: { enabled: false, count: 1, prefix: "" },
          },
        },
      ],
    };

    const staged = await buildStagedPreviewImport({
      queue,
      previewNumber: 123,
      matcher: mockMatcher,
    });

    expect(staged.previewNumber).toBe(123);
    expect(staged.totalDrafts).toBe(4);
    expect(staged.inScopeDrafts).toBe(3);
    expect(staged.readyCount).toBe(1);
    expect(staged.newSeriesCount).toBe(1);
    expect(staged.duplicateCount).toBe(1);

    // Check d-1 (Spider-Man 11)
    const s1 = staged.drafts.find((d) => d.id === "d-1")!;
    expect(s1.status).toBe("READY");
    expect(s1.selected).toBe(true);
    expect(s1.series.isNew).toBe(false);
    expect(s1.series.id).toBe(101);

    // Check d-2 (Spider-Man 10 - Duplicate)
    const s2 = staged.drafts.find((d) => d.id === "d-2")!;
    expect(s2.status).toBe("DUPLICATE");
    expect(s2.selected).toBe(false);

    // Check d-3 (Deadpool - New Series)
    const s3 = staged.drafts.find((d) => d.id === "d-3")!;
    expect(s3.status).toBe("NEW_SERIES");
    expect(s3.selected).toBe(true);
    expect(s3.series.isNew).toBe(true);

    // Check d-4 (DC - out of scope)
    const s4 = staged.drafts.find((d) => d.id === "d-4")!;
    expect(s4.inScope).toBe(false);
    expect(s4.selected).toBe(false);
  });

  it("should_markImportedIssuesAsCommitted_when_syncStagedImportWithDatabaseRuns", async () => {
    const queue: PreviewImportQueue = {
      id: "q-1",
      fileName: "pv123.pdf",
      createdAt: "2026-09-13T00:00:00.000Z",
      updatedAt: "2026-09-13T00:00:00.000Z",
      drafts: [
        {
          id: "d-1",
          sourceTitle: "SPIDER-MAN 11",
          status: "pending",
          warnings: [],
          values: {
            title: "Spider-Man",
            series: { title: "Spider-Man", volume: 1, publisher: { name: "Panini", us: false } },
            number: "11",
            variant: "",
            cover: null,
            format: "Heft",
            releasedate: "2026-10-13",
            price: "5,99",
            individuals: [],
            addinfo: "",
            stories: [],
            bundleItems: [],
            copyBatch: { enabled: false, count: 1, prefix: "" },
          },
        },
        {
          id: "d-3",
          sourceTitle: "WADE WILSON: DEADPOOL 1",
          status: "pending",
          warnings: [],
          values: {
            title: "Wade Wilson: Deadpool",
            series: { title: "Wade Wilson: Deadpool", volume: 1, publisher: { name: "Panini", us: false } },
            number: "1",
            variant: "",
            cover: null,
            format: "Heft",
            releasedate: "2026-12-22",
            price: "4,99",
            individuals: [],
            addinfo: "",
            stories: [],
            bundleItems: [],
            copyBatch: { enabled: false, count: 1, prefix: "" },
          },
        },
      ],
    };

    const staged = await buildStagedPreviewImport({
      queue,
      previewNumber: 123,
      matcher: mockMatcher,
    });

    expect(staged.drafts[0].status).toBe("READY");
    expect(staged.drafts[0].selected).toBe(true);

    // Now simulate that Spider-Man 11 was imported into DB
    const updatedMatcher: PreviewSeriesIssueMatcher = {
      findDeSeries: async (title: string) => {
        if (title.toLowerCase().includes("spider-man")) {
          return { id: 101, title: "Spider-Man (2025)", volume: 1, publisherName: "Panini - Marvel & Icon" };
        }
        return null;
      },
      issueExists: async (seriesId: string | number, number: string) => {
        // Spider-Man 11 is now in DB!
        return seriesId === 101 && (number === "10" || number === "11");
      },
    };

    await syncStagedImportWithDatabase(staged, updatedMatcher);

    expect(staged.drafts[0].status).toBe("COMMITTED");
    expect(staged.drafts[0].selected).toBe(false);
    expect(staged.readyCount).toBe(0);
    expect(staged.newSeriesCount).toBe(1);
    expect(staged.drafts[1].status).toBe("NEW_SERIES");
    expect(staged.drafts[1].selected).toBe(true);
  });

  it("should_recognizeHardcoverDuplicates_when_hardcoverAlreadyInDb", async () => {
    const matcherWithHcInDb: PreviewSeriesIssueMatcher = {
      findDeSeries: async (title: string) => {
        if (title.toLowerCase().includes("spider-man")) {
          return { id: 101, title: "Spider-Man (2025)", volume: 1, publisherName: "Panini - Marvel & Icon" };
        }
        return null;
      },
      issueExists: async (seriesId: string | number, number: string, format?: string, variant?: string) => {
        // Both Softcover #10 and Hardcover #10 are in DB!
        // Hardcover #11 is NOT in DB.
        if (seriesId === 101 && number === "10") {
          if (!format || format === "Softcover" || format === "Hardcover") return true;
        }
        return false;
      },
    };

    const queue: PreviewImportQueue = {
      id: "q-hc",
      fileName: "pv123.pdf",
      createdAt: "2026-09-13T00:00:00.000Z",
      updatedAt: "2026-09-13T00:00:00.000Z",
      drafts: [
        // 1. Hardcover 10 -> already in DB! Must be DUPLICATE!
        {
          id: "d-hc-10",
          sourceTitle: "SPIDER-MAN 10 (HARDCOVER)",
          issueCode: "DAMSM010C",
          status: "pending",
          variantOfDraftId: "d-sc-10",
          warnings: [],
          values: {
            title: "Spider-Man",
            series: { title: "Spider-Man", volume: 1, publisher: { name: "Panini", us: false } },
            number: "10",
            variant: "", // NOT "A"!
            cover: null,
            format: "Hardcover",
            releasedate: "2026-09-15",
            price: "29,00",
            individuals: [],
            addinfo: "",
            stories: [],
            bundleItems: [],
            copyBatch: { enabled: false, count: 1, prefix: "" },
          },
        },
        // 2. Hardcover 11 -> NOT in DB! Must be READY!
        {
          id: "d-hc-11",
          sourceTitle: "SPIDER-MAN 11 (HARDCOVER)",
          issueCode: "DAMSM011C",
          status: "pending",
          variantOfDraftId: "d-sc-11",
          warnings: [],
          values: {
            title: "Spider-Man",
            series: { title: "Spider-Man", volume: 1, publisher: { name: "Panini", us: false } },
            number: "11",
            variant: "", // NOT "A"!
            cover: null,
            format: "Hardcover",
            releasedate: "2026-10-13",
            price: "29,00",
            individuals: [],
            addinfo: "",
            stories: [],
            bundleItems: [],
            copyBatch: { enabled: false, count: 1, prefix: "" },
          },
        },
      ],
    };

    const staged = await buildStagedPreviewImport({
      queue,
      previewNumber: 123,
      matcher: matcherWithHcInDb,
    });

    // Hardcover 10 must be recognized as DUPLICATE even though it is a variant companion!
    const hc10 = staged.drafts.find((d) => d.id === "d-hc-10")!;
    expect(hc10.status).toBe("DUPLICATE");
    expect(hc10.selected).toBe(false);
    expect(hc10.issue.variant).toBe("");

    // Hardcover 11 must be READY
    const hc11 = staged.drafts.find((d) => d.id === "d-hc-11")!;
    expect(hc11.status).toBe("READY");
    expect(hc11.selected).toBe(true);
    expect(hc11.issue.variant).toBe("");
  });

  it("should_treatNewVolumeAsNewSeries_when_onlyPreviousVolumeExistsInDb", async () => {
    const matcherWithVol10: PreviewSeriesIssueMatcher = {
      findDeSeries: async (title: string, volume?: number) => {
        if (title.toLowerCase() === "punisher" && volume === 10) {
          return { id: 200, title: "Punisher", volume: 10, publisherName: "Panini - Marvel & Icon" };
        }
        return null;
      },
      issueExists: async (seriesId: string | number, number: string) => {
        // Punisher Vol 10 #1 is in DB
        return seriesId === 200 && number === "1";
      },
    };

    const queue: PreviewImportQueue = {
      id: "q-punisher",
      fileName: "pv123.pdf",
      createdAt: "2026-09-13T00:00:00.000Z",
      updatedAt: "2026-09-13T00:00:00.000Z",
      drafts: [
        {
          id: "d-punisher-vol11",
          sourceTitle: "PUNISHER 1",
          issueCode: "DPUN11001",
          status: "pending",
          warnings: [],
          values: {
            title: "Punisher",
            series: { title: "Punisher", volume: 11, publisher: { name: "Panini", us: false } },
            number: "1",
            variant: "",
            cover: null,
            format: "Softcover",
            releasedate: "2026-10-13",
            price: "15,00",
            individuals: [],
            addinfo: "",
            stories: [],
            bundleItems: [],
            copyBatch: { enabled: false, count: 1, prefix: "" },
          },
        },
      ],
    };

    const staged = await buildStagedPreviewImport({
      queue,
      previewNumber: 123,
      matcher: matcherWithVol10,
    });

    const punisherDraft = staged.drafts[0];
    expect(punisherDraft.series.volume).toBe(11);
    expect(punisherDraft.series.isNew).toBe(true);
    expect(punisherDraft.series.id).toBeNull();
    expect(punisherDraft.status).toBe("NEW_SERIES");
    expect(punisherDraft.selected).toBe(true);

    // Syncing with DB should preserve Volume 11 and NEW_SERIES
    await syncStagedImportWithDatabase(staged, matcherWithVol10);
    expect(punisherDraft.series.volume).toBe(11);
    expect(punisherDraft.series.isNew).toBe(true);
    expect(punisherDraft.status).toBe("NEW_SERIES");
  });
});

