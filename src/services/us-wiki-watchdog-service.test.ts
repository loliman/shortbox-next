import { classifyWikiSyncDiff } from "./us-wiki-watchdog-service";

describe("classifyWikiSyncDiff", () => {
  it("should return missing when remote page is absent or marked missing", () => {
    expect(
      classifyWikiSyncDiff({ wikiTitle: "Amazing Spider-Man Vol 1 1", wikiRevId: 100 }, undefined),
    ).toBe("missing");

    expect(
      classifyWikiSyncDiff(
        { wikiTitle: "Amazing Spider-Man Vol 1 1", wikiRevId: 100 },
        { pageId: 1, title: "Amazing Spider-Man Vol 1 1", missing: true, redirected: false },
      ),
    ).toBe("missing");
  });

  it("should return renamed when remote title differs from local wikiTitle", () => {
    expect(
      classifyWikiSyncDiff(
        { wikiTitle: "Old Series Vol 1 1", wikiRevId: 100 },
        { pageId: 1, title: "New Series Vol 1 1", revId: 101, missing: false, redirected: false },
      ),
    ).toBe("renamed");
  });

  it("should return content_changed when title matches but revId changed", () => {
    expect(
      classifyWikiSyncDiff(
        { wikiTitle: "Amazing_Spider-Man_Vol_1_1", wikiRevId: 100 },
        {
          pageId: 1,
          title: "Amazing Spider-Man Vol 1 1",
          revId: 105,
          missing: false,
          redirected: false,
        },
      ),
    ).toBe("content_changed");
  });

  it("should return unchanged when normalized title and revId match", () => {
    expect(
      classifyWikiSyncDiff(
        { wikiTitle: "Amazing_Spider-Man_Vol_1_1", wikiRevId: 100 },
        {
          pageId: 1,
          title: "Amazing Spider-Man Vol 1 1",
          revId: 100,
          missing: false,
          redirected: false,
        },
      ),
    ).toBe("unchanged");
  });

  it("should return renamed when expectedLocalTitle differs from remote title even if wikiTitle matches", () => {
    expect(
      classifyWikiSyncDiff(
        {
          wikiTitle: "Invincible Iron Man Vol 1",
          wikiRevId: 100,
          expectedLocalTitle: "Iron Man: Director of S.H.I.E.L.D. Vol 1",
        },
        {
          pageId: 120066,
          title: "Invincible Iron Man Vol 1",
          revId: 100,
          missing: false,
          redirected: false,
        },
      ),
    ).toBe("renamed");
  });
});
