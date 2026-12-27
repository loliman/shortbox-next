import { classifyWikiSyncDiff, resolveFindingLocalWikiTitle } from "./us-wiki-watchdog-service";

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

  it("should return unchanged when stored wikiTitle already matches remote title even if expectedLocalTitle differs", () => {
    expect(
      classifyWikiSyncDiff(
        {
          wikiTitle: "Amazing Spider-Man Vol 2 500",
          wikiRevId: 100,
          expectedLocalTitle: "Amazing Spider-Man Vol 1 500",
        },
        {
          pageId: 28240,
          title: "Amazing Spider-Man Vol 2 500",
          revId: 100,
          missing: false,
          redirected: false,
        },
      ),
    ).toBe("unchanged");
  });

  it("should return renamed when wikiTitle is empty and expectedLocalTitle differs from remote title", () => {
    expect(
      classifyWikiSyncDiff(
        {
          wikiTitle: "",
          wikiRevId: null,
          expectedLocalTitle: "Amazing Spider-Man Vol 1 500",
        },
        {
          pageId: 28240,
          title: "Amazing Spider-Man Vol 2 500",
          revId: 100,
          missing: false,
          redirected: false,
        },
      ),
    ).toBe("renamed");
  });

  it("should treat underscores, slash spacing, typographic apostrophes, and URI encoding as unchanged", () => {
    expect(
      classifyWikiSyncDiff(
        {
          wikiTitle: "Devil's_Reign_½:_Silver_Surfer_/_Witchblade_Vol_1_½",
          wikiRevId: 100,
          expectedLocalTitle: "Devil’s Reign ½: Silver Surfer / Witchblade Vol 1 ½",
        },
        {
          pageId: 142957,
          title: "Devil's Reign ½: Silver Surfer/Witchblade Vol 1 ½",
          revId: 100,
          missing: false,
          redirected: false,
        },
      ),
    ).toBe("unchanged");
  });

  it("should use expectedLocalTitle when stored wikiTitle already matches remote title on rename", () => {
    expect(
      resolveFindingLocalWikiTitle(
        "renamed",
        "Invincible Iron Man Vol 1",
        "Iron Man: Director of S.H.I.E.L.D. Vol 1",
        "Invincible Iron Man Vol 1",
      ),
    ).toBe("Iron Man: Director of S.H.I.E.L.D. Vol 1");
  });
});
