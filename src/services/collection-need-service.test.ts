import {
  isIssueNeededInCollection,
  isIssueNotNeededInCollection,
  isUsIssueKeptByCollectionRules,
} from "./collection-need-service";

describe("isUsIssueKeptByCollectionRules", () => {
  it("should keep historical material before 2023-06-01", () => {
    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Amazing Spider-Man",
        seriesStartYear: 2022,
        releaseDate: "2023-05-31",
        publisherName: "Marvel Comics",
      })
    ).toBe(true);
  });

  it("should keep Star Wars Vol. 3 up to #50 and sell post-Fall 2024 series", () => {
    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Star Wars",
        seriesVolume: 3,
        seriesStartYear: 2020,
        issueNumber: "50",
        releaseDate: "2024-09-11",
        publisherName: "Marvel Comics",
      })
    ).toBe(true);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Star Wars: Battle of Jakku - Insurgency Rising",
        seriesVolume: 1,
        seriesStartYear: 2024,
        issueNumber: "1",
        seriesFirstIssueReleaseDate: "2024-10-02",
        releaseDate: "2024-10-02",
        publisherName: "Marvel Comics",
      })
    ).toBe(false);
  });

  it("should keep Krakoa finale / Blood Hunt X-Men and sell From the Ashes", () => {
    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Fall of the House of X",
        seriesStartYear: 2024,
        issueNumber: "5",
        releaseDate: "2024-05-22",
        publisherName: "Marvel Comics",
      })
    ).toBe(true);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "X-Men: Blood Hunt - Psylocke",
        seriesStartYear: 2024,
        issueNumber: "1",
        releaseDate: "2024-07-03",
        publisherName: "Marvel Comics",
      })
    ).toBe(true);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "X-Men",
        seriesVolume: 7,
        seriesStartYear: 2024,
        issueNumber: "1",
        seriesFirstIssueReleaseDate: "2024-07-10",
        releaseDate: "2024-07-10",
        publisherName: "Marvel Comics",
      })
    ).toBe(false);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Uncanny X-Men",
        seriesVolume: 6,
        seriesStartYear: 2024,
        issueNumber: "1",
        seriesFirstIssueReleaseDate: "2024-08-07",
        releaseDate: "2024-08-07",
        publisherName: "Marvel Comics",
      })
    ).toBe(false);
  });

  it("should keep Earth-1610 Ultimate Universe and sell Earth-6160 from 2023-06-21", () => {
    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Ultimate Spider-Man",
        seriesVolume: 1,
        seriesStartYear: 2000,
        issueNumber: "1",
        releaseDate: "2000-09-06",
        publisherName: "Marvel Comics",
      })
    ).toBe(true);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Ultimate Invasion",
        seriesVolume: 1,
        seriesStartYear: 2023,
        issueNumber: "1",
        seriesFirstIssueReleaseDate: "2023-06-21",
        releaseDate: "2023-06-21",
        publisherName: "Marvel Comics",
      })
    ).toBe(false);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Ultimate Spider-Man",
        seriesVolume: 3,
        seriesStartYear: 2024,
        issueNumber: "1",
        seriesFirstIssueReleaseDate: "2024-01-10",
        releaseDate: "2024-01-10",
        publisherName: "Marvel Comics",
      })
    ).toBe(false);
  });

  it("should keep Earth-616 up to Blood Hunt (July 2024) and sell after or on Doom kill-switch", () => {
    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Avengers",
        seriesVolume: 9,
        seriesStartYear: 2023,
        issueNumber: "16",
        releaseDate: "2024-07-24",
        publisherName: "Marvel Comics",
      })
    ).toBe(true);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Avengers",
        seriesVolume: 9,
        seriesStartYear: 2023,
        issueNumber: "17",
        releaseDate: "2024-08-14",
        publisherName: "Marvel Comics",
      })
    ).toBe(false);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Doctor Strange",
        seriesVolume: 6,
        seriesStartYear: 2023,
        issueNumber: "18",
        releaseDate: "2024-07-15",
        arcTitles: ["One World Under Doom"],
        publisherName: "Marvel Comics",
      })
    ).toBe(false);

    // Classic Doctor Strange, Sorcerer Supreme (1988) must NOT be killed by the Doom kill-switch
    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Doctor Strange, Sorcerer Supreme",
        seriesVolume: 1,
        seriesStartYear: 1988,
        issueNumber: "1",
        releaseDate: "1988-11-01",
        publisherName: "Marvel Comics",
      })
    ).toBe(true);
  });

  it("should apply 2024-08-31 cutoff on issue #1 for outside-616 titles", () => {
    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Alien: Paradiso",
        seriesStartYear: 2024,
        issueNumber: "2",
        seriesFirstIssueReleaseDate: "2024-08-28",
        releaseDate: "2024-09-25",
        publisherName: "20th Century Studios",
      })
    ).toBe(true);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Alien: Romulus",
        seriesStartYear: 2024,
        issueNumber: "1",
        seriesFirstIssueReleaseDate: "2024-10-23",
        releaseDate: "2024-10-23",
        publisherName: "20th Century Studios",
      })
    ).toBe(false);
  });
});

describe("isIssueNeededInCollection", () => {
  it("should return false when session is missing or any variant is collected", () => {
    expect(
      isIssueNeededInCollection({
        us: true,
        hasSession: false,
        anyVariantCollected: false,
        issue: { seriesTitle: "Spider-Man", seriesStartYear: 1990 },
      })
    ).toBe(false);

    expect(
      isIssueNeededInCollection({
        us: false,
        hasSession: true,
        anyVariantCollected: true,
        issue: { seriesTitle: "Spider-Man", seriesStartYear: 1998 },
      })
    ).toBe(false);
  });

  it("should apply One-Drop-Rule and duplicate check for DE anthologies", () => {
    const keepParent = {
      seriesTitle: "Avengers",
      seriesStartYear: 2023,
      releaseDate: "2024-07-10",
      publisherName: "Marvel Comics",
    };
    const sellParent = {
      seriesTitle: "Avengers",
      seriesStartYear: 2023,
      releaseDate: "2024-09-10",
      publisherName: "Marvel Comics",
    };

    // Uncollected KEEP story + uncollected SELL story -> Benötigt
    expect(
      isIssueNeededInCollection({
        us: false,
        hasSession: true,
        anyVariantCollected: false,
        issue: { seriesTitle: "Avengers", seriesStartYear: 2024 },
        stories: [
          { collected: false, parentIssue: keepParent },
          { collected: false, parentIssue: sellParent },
        ],
      })
    ).toBe(true);

    // KEEP story already collected elsewhere, only SELL story uncollected -> NOT needed
    expect(
      isIssueNeededInCollection({
        us: false,
        hasSession: true,
        anyVariantCollected: false,
        issue: { seriesTitle: "Avengers", seriesStartYear: 2024 },
        stories: [
          { collected: true, parentIssue: keepParent },
          { collected: false, parentIssue: sellParent },
        ],
      })
    ).toBe(false);

    // All stories already collected elsewhere -> NOT needed (duplicate)
    expect(
      isIssueNeededInCollection({
        us: false,
        hasSession: true,
        anyVariantCollected: false,
        issue: { seriesTitle: "Avengers", seriesStartYear: 2024 },
        stories: [{ collected: true, parentIssue: keepParent }],
      })
    ).toBe(false);

    // Reprint-only (firstApp: false) -> NOT needed even if uncollected and KEEP US material
    expect(
      isIssueNeededInCollection({
        us: false,
        hasSession: true,
        anyVariantCollected: false,
        issue: { seriesTitle: "Star Wars Comics: The Clone Wars Deluxe", seriesStartYear: 2026 },
        stories: [{ collected: false, firstApp: false, parentIssue: keepParent }],
      })
    ).toBe(false);

    // First-print (firstApp: true) uncollected KEEP story -> needed
    expect(
      isIssueNeededInCollection({
        us: false,
        hasSession: true,
        anyVariantCollected: false,
        issue: { seriesTitle: "Avengers", seriesStartYear: 2024 },
        stories: [{ collected: false, firstApp: true, parentIssue: keepParent }],
      })
    ).toBe(true);
  });

  it("should exclude post-Blood-Hunt legacy Tsunami Venom issues and 2025 Weapon X-Men", () => {
    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Venom",
        seriesStartYear: 2003,
        issueNumber: "250",
        seriesFirstIssueReleaseDate: "2003-05-07",
        releaseDate: "2025-01-10",
        publisherName: "Tsunami",
      })
    ).toBe(false);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Weapon X-Men",
        seriesStartYear: 2025,
        issueNumber: "2",
        seriesFirstIssueReleaseDate: "2025-02-19",
        releaseDate: "2025-03-26",
        publisherName: "Marvel Comics",
      })
    ).toBe(false);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Weapon X-Men",
        seriesStartYear: 2024,
        issueNumber: "1",
        seriesFirstIssueReleaseDate: "2024-03-06",
        releaseDate: "2024-03-06",
        publisherName: "Marvel Comics",
      })
    ).toBe(true);
  });

  it("should ignore issues without a releaseDate (no startYear fallback)", () => {
    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Miles Morales: Spider-Man",
        seriesStartYear: 2023,
        issueNumber: "37",
        seriesFirstIssueReleaseDate: "2022-12-07",
        releaseDate: null,
        publisherName: "Marvel Comics",
      })
    ).toBe(false);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Conan the King",
        seriesStartYear: 1984,
        issueNumber: "33",
        releaseDate: null,
        publisherName: "Marvel Comics",
      })
    ).toBe(false);

    expect(
      isIssueNeededInCollection({
        us: false,
        hasSession: true,
        anyVariantCollected: false,
        issue: {
          seriesTitle: "Avengers",
          seriesStartYear: 2020,
          releaseDate: null,
        },
        stories: [],
      })
    ).toBe(false);
  });

  it("should exclude the entire Deadpool (2024) Cody Ziglar run as a special rule", () => {
    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Deadpool",
        seriesVolume: 9,
        seriesStartYear: 2024,
        issueNumber: "1",
        seriesFirstIssueReleaseDate: "2024-04-03",
        releaseDate: "2024-04-03",
        publisherName: "Marvel Comics",
      })
    ).toBe(false);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Deadpool",
        seriesVolume: 9,
        seriesStartYear: 2024,
        issueNumber: "4",
        seriesFirstIssueReleaseDate: "2024-04-03",
        releaseDate: "2024-07-03",
        publisherName: "Marvel Comics",
      })
    ).toBe(false);
  });

  it("should exclude Heir of Apocalypse, FCBD 2024 'The Fire Still Burns', and Star Wars: Ahsoka", () => {
    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "X-Men: Heir of Apocalypse",
        seriesStartYear: 2024,
        issueNumber: "1",
        seriesFirstIssueReleaseDate: "2024-06-12",
        releaseDate: "2024-06-12",
        publisherName: "Marvel Comics",
      })
    ).toBe(false);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Free Comic Book Day 2024: Blood Hunt/X-Men",
        seriesStartYear: 2024,
        issueNumber: "1",
        seriesFirstIssueReleaseDate: "2024-05-04",
        releaseDate: "2024-05-04",
        storyTitles: ["The Fire Still Burns"],
        publisherName: "Marvel Comics",
      })
    ).toBe(false);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Free Comic Book Day 2024: Blood Hunt/X-Men",
        seriesStartYear: 2024,
        issueNumber: "1",
        seriesFirstIssueReleaseDate: "2024-05-04",
        releaseDate: "2024-05-04",
        storyTitles: ["Nightfall"],
        publisherName: "Marvel Comics",
      })
    ).toBe(true);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Star Wars: Ahsoka",
        seriesStartYear: 2024,
        issueNumber: "4",
        seriesFirstIssueReleaseDate: "2024-07-10",
        releaseDate: "2024-10-09",
        publisherName: "Marvel Comics",
      })
    ).toBe(false);
  });

  it("should exclude special user exclusions (Aliens vs. Avengers, Predator vs. Black Panther, Spider-Boy 2024, Weapon X-Traction)", () => {
    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Aliens vs. Avengers",
        seriesStartYear: 2024,
        issueNumber: "1",
        seriesFirstIssueReleaseDate: "2024-08-28",
        releaseDate: "2024-08-28",
        publisherName: "20th Century Studios",
      })
    ).toBe(false);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Predator vs. Black Panther",
        seriesStartYear: 2024,
        issueNumber: "1",
        seriesFirstIssueReleaseDate: "2024-08-21",
        releaseDate: "2024-08-21",
        publisherName: "20th Century Studios",
      })
    ).toBe(false);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Spider-Boy",
        seriesStartYear: 2024,
        issueNumber: "5",
        seriesFirstIssueReleaseDate: "2023-11-01",
        releaseDate: "2024-03-20",
        publisherName: "Marvel Comics",
      })
    ).toBe(false);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Incredible Hulk",
        seriesStartYear: 2023,
        issueNumber: "14",
        releaseDate: "2024-07-17",
        storyTitles: ["Deadpool and Wolverine: Weapon X-Traction Part One"],
        publisherName: "Marvel Comics",
      })
    ).toBe(false);

    expect(
      isUsIssueKeptByCollectionRules({
        seriesTitle: "Spectacular Spider-Men",
        seriesStartYear: 2024,
        issueNumber: "1",
        seriesFirstIssueReleaseDate: "2024-03-06",
        releaseDate: "2024-03-06",
        publisherName: "Marvel Comics",
      })
    ).toBe(false);
  });
});

describe("isIssueNotNeededInCollection", () => {
  it("should only match collected issues that do NOT satisfy the needed rules", () => {
    const keepParent = {
      seriesTitle: "Avengers",
      seriesStartYear: 2023,
      releaseDate: "2024-07-10",
      publisherName: "Marvel Comics",
    };
    const sellParent = {
      seriesTitle: "Avengers",
      seriesStartYear: 2023,
      releaseDate: "2024-09-10",
      publisherName: "Marvel Comics",
    };

    // Uncollected issue -> false (only collected = true issues belong in "Nicht benötigt")
    expect(
      isIssueNotNeededInCollection({
        us: false,
        hasSession: true,
        anyVariantCollected: false,
        issue: { seriesTitle: "Avengers", seriesStartYear: 2024 },
        stories: [{ collected: false, parentIssue: sellParent }],
      })
    ).toBe(false);

    // Collected issue with only SELL stories -> true (even though story.collected is true on this issue)
    expect(
      isIssueNotNeededInCollection({
        us: false,
        hasSession: true,
        anyVariantCollected: true,
        issue: { seriesTitle: "Avengers", seriesStartYear: 2024 },
        stories: [{ collected: true, parentIssue: sellParent }],
      })
    ).toBe(true);

    // Collected issue containing a KEEP story -> false (belongs in collection)
    expect(
      isIssueNotNeededInCollection({
        us: false,
        hasSession: true,
        anyVariantCollected: true,
        issue: { seriesTitle: "Avengers", seriesStartYear: 2024 },
        stories: [
          { collected: true, parentIssue: keepParent },
          { collected: true, parentIssue: sellParent },
        ],
      })
    ).toBe(false);

    // DE issue without stories -> false for both Benötigt and Nicht benötigt
    expect(
      isIssueNeededInCollection({
        us: false,
        hasSession: true,
        anyVariantCollected: false,
        issue: { seriesTitle: "Spider-Man Magazin", seriesStartYear: 2022, releaseDate: "2022-05-01" },
        stories: [],
      })
    ).toBe(false);

    expect(
      isIssueNotNeededInCollection({
        us: false,
        hasSession: true,
        anyVariantCollected: true,
        issue: { seriesTitle: "Spider-Man Magazin", seriesStartYear: 2026, releaseDate: "2026-09-01" },
        stories: [],
      })
    ).toBe(false);

    // Historical classic without US releaseDate -> NOT marked as Nicht benötigt
    expect(
      isIssueNotNeededInCollection({
        us: false,
        hasSession: true,
        anyVariantCollected: true,
        issue: { seriesTitle: "Bastei Comic Edition", seriesStartYear: 1990, releaseDate: "1990-01-01" },
        stories: [
          {
            collected: true,
            parentIssue: {
              seriesTitle: "Marvel Graphic Novel",
              seriesStartYear: 1982,
              releaseDate: null,
              publisherName: "Marvel Comics",
            },
          },
        ],
      })
    ).toBe(false);

    // 2025 series without US releaseDate -> still marked as Nicht benötigt
    expect(
      isIssueNotNeededInCollection({
        us: false,
        hasSession: true,
        anyVariantCollected: true,
        issue: { seriesTitle: "Jeff Der Landhai", seriesStartYear: 2026, releaseDate: "2026-05-26" },
        stories: [
          {
            collected: true,
            parentIssue: {
              seriesTitle: "Jeff the Land Shark",
              seriesStartYear: 2025,
              releaseDate: null,
              publisherName: "Marvel Comics",
            },
          },
        ],
      })
    ).toBe(true);
  });
});
