import {
  buildIssueSubtitle,
  buildMarvelFandomUrl,
  classifyChangeRequest,
  computeIssueFieldDiffs,
  computeIssuePatch,
  parseWatchdogFinding,
} from "./change-request-service";

describe("change-request-service", () => {
  describe("parseWatchdogFinding", () => {
    it("should parse a wiki_renamed watchdog entry with Marvel Fandom URL", () => {
      const finding = parseWatchdogFinding(
        {
          source: "us-wiki-watchdog",
          kind: "wiki_renamed",
          seriesId: "42",
          label: "Iron Man (Vol. 1)",
          wikiPageId: 12345,
          localWikiTitle: "Iron Man Vol 1 35",
          fandomWikiTitle: "Invincible Iron Man Vol 1 35",
          localWikiRevId: 100,
          fandomWikiRevId: 200,
        },
        "SERIES"
      );

      expect(finding).toEqual({
        source: "us-wiki-watchdog",
        kind: "wiki_renamed",
        entityType: "SERIES",
        entityId: "42",
        label: "Iron Man (Vol. 1)",
        wikiPageId: 12345,
        localWikiTitle: "Iron Man Vol 1 35",
        fandomWikiTitle: "Invincible Iron Man Vol 1 35",
        localWikiRevId: 100,
        fandomWikiRevId: 200,
        wikiUrl: "https://marvel.fandom.com/wiki/Invincible_Iron_Man_Vol_1_35",
      });
    });

    it("should return null for non-watchdog user reports", () => {
      expect(
        parseWatchdogFinding({
          issue: { id: 1 },
          item: { pages: 48 },
        })
      ).toBeNull();
    });
  });

  describe("classifyChangeRequest", () => {
    it("should classify user reports and watchdog categories accurately", () => {
      expect(classifyChangeRequest({ type: "ISSUE", changeRequest: { item: { pages: 48 } } })).toBe(
        "user_report"
      );
      expect(
        classifyChangeRequest({
          type: "ISSUE",
          changeRequest: { source: "us-wiki-watchdog", kind: "wiki_renamed" },
        })
      ).toBe("wiki_renamed");
      expect(
        classifyChangeRequest({
          type: "SERIES",
          changeRequest: { source: "us-wiki-watchdog", kind: "content_changed" },
        })
      ).toBe("wiki_content_changed");
      expect(
        classifyChangeRequest({
          type: "ISSUE",
          changeRequest: { source: "us-wiki-watchdog", kind: "missing" },
        })
      ).toBe("wiki_missing");
    });
  });

  describe("computeIssueFieldDiffs", () => {
    it("should return only changed fields with German labels", () => {
      const diffs = computeIssueFieldDiffs(
        {
          title: "Alter Titel",
          pages: 48,
          price: 4.99,
          releasedate: "1900-01-01",
          isbn: "",
        },
        {
          title: "Neuer Titel",
          pages: 52,
          price: 4.99,
          releasedate: "",
          isbn: "978-3-1234",
        },
        false
      );

      expect(diffs).toEqual([
        { path: "title", label: "Titel", category: "issue", before: "Alter Titel", after: "Neuer Titel" },
        { path: "pages", label: "Seiten", category: "issue", before: "48", after: "52" },
        { path: "isbn", label: "ISBN", category: "issue", before: "—", after: "978-3-1234" },
      ]);
    });

    it("should skip format and variant diffs for US issues", () => {
      const diffs = computeIssueFieldDiffs(
        { format: "Heft", variant: "A", pages: 32 },
        { format: "", variant: "", pages: 36 },
        true
      );

      expect(diffs).toEqual([
        { path: "pages", label: "Seiten", category: "issue", before: "32", after: "36" },
      ]);
    });

    it("should detect story-level changes", () => {
      const diffs = computeIssueFieldDiffs(
        {
          stories: [{ number: 1, title: "Alt", individuals: [{ name: "Stan Lee", type: ["WRITER"] }] }],
        },
        {
          stories: [
            { number: 1, title: "Neu", individuals: [{ name: "Stan Lee", type: ["WRITER"] }] },
          ],
        },
        false
      );

      expect(diffs).toEqual([
        { path: "stories[0].title", label: "Story #1: Titel", category: "story", before: "Alt", after: "Neu" },
      ]);
    });
  });

  describe("computeIssuePatch", () => {
    it("should keep identifying context and only changed fields", () => {
      const patch = computeIssuePatch(
        {
          id: 10,
          number: "5",
          format: "Heft",
          variant: "",
          pages: 48,
          price: 4.99,
          title: "Alt",
          stories: [{ number: 1, title: "Story A" }],
        },
        {
          id: 10,
          number: "5",
          format: "Heft",
          variant: "",
          pages: 52,
          price: 4.99,
          title: "Alt",
          stories: [{ number: 1, title: "Story A" }],
        }
      );

      expect(patch).toEqual({
        id: 10,
        number: "5",
        format: "Heft",
        variant: "",
        pages: 52,
      });
      expect(patch).not.toHaveProperty("price");
      expect(patch).not.toHaveProperty("stories");
    });
  });

  describe("buildIssueSubtitle & buildMarvelFandomUrl", () => {
    it("should format variant label with space before Variant", () => {
      expect(buildIssueSubtitle({ format: "Heft", variant: "Janson" })).toBe(
        "Heft (Janson Variant)"
      );
      expect(buildIssueSubtitle({ format: "Heft", variant: "" })).toBe("Heft (Reguläre Ausgabe)");
    });

    it("should build Fandom URL from title or fallback to curid", () => {
      expect(buildMarvelFandomUrl("Amazing Spider-Man Vol 1 1", 123)).toBe(
        "https://marvel.fandom.com/wiki/Amazing_Spider-Man_Vol_1_1"
      );
      expect(buildMarvelFandomUrl(null, 999)).toBe("https://marvel.fandom.com/wiki/?curid=999");
    });
  });
});
