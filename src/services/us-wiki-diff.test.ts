import {
  computeUsWikiIssueDiffs,
  computeUsWikiSeriesDiffs,
  type LocalUsIssueSnapshot,
  type LocalUsSeriesSnapshot,
} from "./us-wiki-diff";
import type { CrawledIssue, CrawledSeries } from "../lib/server/marvel-crawler-types";

describe("us-wiki-diff", () => {
  const baseSeriesLocal: LocalUsSeriesSnapshot = {
    id: "10",
    title: "Amazing Spider-Man",
    volume: 1,
    startYear: 1963,
    endYear: 1998,
    genre: "Superhero",
    publisherName: "Marvel Comics",
    wikiTitle: "Amazing Spider-Man Vol 1",
  };

  const baseSeriesRemote: CrawledSeries = {
    title: "Amazing Spider-Man",
    volume: 1,
    startyear: 1963,
    endyear: 1998,
    publisherName: "Marvel Comics",
    genre: "Superhero",
    wikiPageId: 100,
    wikiTitle: "Amazing Spider-Man Vol 1",
    wikiRevId: 200,
  };

  it("should_returnNoSeriesDiffs_when_fieldsMatch", () => {
    expect(computeUsWikiSeriesDiffs(baseSeriesLocal, baseSeriesRemote)).toEqual([]);
  });

  it("should_detectSeriesMetadataDiffs_when_endYearOrGenreChanged", () => {
    const diffs = computeUsWikiSeriesDiffs(baseSeriesLocal, {
      ...baseSeriesRemote,
      endyear: 2026,
      genre: "Superhero, Action",
    });

    expect(diffs).toHaveLength(2);
    expect(diffs.map((d) => d.path)).toEqual(["series.endYear", "series.genre"]);
  });

  const baseIssueLocal: LocalUsIssueSnapshot = {
    id: "1",
    number: "1",
    legacyNumber: "801",
    wikiTitle: "Amazing Spider-Man Vol 5 1",
    primaryVariant: {
      id: "11",
      format: "Comic",
      variantLabel: "",
      releaseDate: "2018-07-11",
      price: 5.99,
      currency: "USD",
      coverUrl: "https://example.com/cover.jpg",
      coverIndividuals: [{ name: "Ryan Ottley", type: "ARTIST" }],
    },
    variants: [
      {
        id: "11",
        format: "Comic",
        variantLabel: "",
        releaseDate: "2018-07-11",
        price: 5.99,
        currency: "USD",
        coverUrl: "https://example.com/cover.jpg",
        coverIndividuals: [{ name: "Ryan Ottley", type: "ARTIST" }],
      },
    ],
    individuals: [{ name: "Nick Lowe", type: "EDITOR" }],
    arcs: [{ title: "Back to Basics", type: "STORY_ARC" }],
    stories: [
      {
        id: "101",
        number: 1,
        title: "Back to Basics",
        individuals: [{ name: "Nick Spencer", type: "WRITER" }],
        appearances: [{ name: "Peter Parker", type: "CHARACTER", role: "MAIN" }],
      },
    ],
  };

  const baseIssueRemote: CrawledIssue = {
    number: "1",
    legacyNumber: "801",
    releasedate: "2018-07-11",
    price: 5.99,
    currency: "USD",
    cover: {
      number: 1,
      url: "https://example.com/cover.jpg",
      individuals: [{ name: "Ryan Ottley", type: "ARTIST" }],
    },
    individuals: [{ name: "Nick Lowe", type: "EDITOR" }],
    arcs: [{ title: "Back to Basics", type: "STORY_ARC" }],
    variants: [],
    stories: [
      {
        number: 1,
        title: "Back to Basics",
        individuals: [{ name: "Nick Spencer", type: "WRITER" }],
        appearances: [{ name: "Peter Parker", type: "CHARACTER", role: "MAIN" }],
      },
    ],
  };

  it("should_returnNoIssueDiffs_when_allFieldsMatch", () => {
    expect(computeUsWikiIssueDiffs(baseIssueLocal, baseIssueRemote)).toEqual([]);
  });

  it("should_detectIssueMetadataVariantAndStoryDiffs_when_wikiChanged", () => {
    const diffs = computeUsWikiIssueDiffs(baseIssueLocal, {
      ...baseIssueRemote,
      price: 4.99,
      variants: [
        {
          number: "1",
          variant: "Ross Variant",
          releasedate: "2018-07-11",
          price: 4.99,
          currency: "USD",
          stories: [],
          cover: {
            number: 1,
            url: "https://example.com/ross.jpg",
            individuals: [{ name: "Alex Ross", type: "ARTIST" }],
          },
        },
      ],
      stories: [
        {
          number: 1,
          title: "Back to Basics (Part 1)",
          individuals: [
            { name: "Nick Spencer", type: "WRITER" },
            { name: "Ryan Ottley", type: "PENCILER" },
          ],
          appearances: [{ name: "Peter Parker", type: "CHARACTER", role: "MAIN" }],
        },
      ],
    });

    expect(diffs.map((d) => d.path)).toEqual([
      "issue.price",
      "variants.ross variant",
      "stories[1].title",
      "stories[1].individuals",
    ]);
  });
});
