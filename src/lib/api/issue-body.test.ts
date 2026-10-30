import { validateCreateIssueBody, validateDeleteIssueBody, validateEditIssueBody } from "./issue-body";

describe("validateEditIssueBody & validateCreateIssueBody", () => {
  it("should_preserve_collected_and_verified_flags_when_validating_issue_edits", async () => {
    const result = await validateEditIssueBody({
      item: {
        id: "123",
        number: "1",
        format: "",
        series: {
          title: "Batman",
          volume: 1,
          publisher: {
            name: "Panini",
          },
        },
        collected: true,
        verified: false,
      },
    });

    expect(result.item.collected).toBe(true);
    expect(result.item.verified).toBe(false);
  });

  it("should_preserve_stories_translators_appearances_parts_bundle_items_and_external_ids", async () => {
    const rawPayload = {
      item: {
        title: "Die Rächer",
        series: {
          title: "Marvel Klassik",
          volume: 1,
          publisher: {
            name: "Panini",
            us: false,
          },
        },
        number: "12",
        format: "Hardcover",
        variant: "Limitiert",
        variantId: "789",
        releasedate: "2025-10-15",
        pages: 148,
        price: 29,
        currency: "EUR",
        isbn: "9783741612345",
        limitation: "333",
        comicguideid: 112233,
        gcdid: 445566,
        addinfo: "Sonderausgabe",
        stories: [
          {
            number: 1,
            title: "Der Tag der Rächer, Teil 1",
            part: "1/2",
            addinfo: "Erstveröffentlichung",
            exclusive: false,
            individuals: [
              { name: "Michael Strittmatter", type: ["TRANSLATOR"] },
            ],
            appearances: [
              { name: "Iron Man", type: "CHARACTER", role: "FEATURED" },
            ],
            parent: {
              number: 4,
              issue: {
                number: "1",
                series: {
                  title: "The Avengers",
                  volume: 1,
                },
              },
            },
          },
        ],
        bundleItems: [
          {
            position: 1,
            rawTitle: "Spider-Man #1",
            addinfo: "Remittende",
            containedIssue: {
              number: "1",
              format: "Heft",
              variant: "A",
              series: {
                title: "Spider-Man",
                volume: 2,
                publisher: {
                  name: "Panini",
                  us: false,
                },
              },
            },
          },
        ],
      },
    };

    const validatedCreate = await validateCreateIssueBody(rawPayload);

    expect(validatedCreate.item.comicguideid).toBe(112233);
    expect(validatedCreate.item.gcdid).toBe(445566);
    expect(validatedCreate.item.variantId).toBe("789");
    expect(validatedCreate.item.stories).toHaveLength(1);
    const story = validatedCreate.item.stories?.[0];
    expect(story?.title).toBe("Der Tag der Rächer, Teil 1");
    expect(story?.part).toBe("1/2");
    expect(story?.individuals).toEqual([
      { name: "Michael Strittmatter", type: ["TRANSLATOR"] },
    ]);
    expect(story?.appearances).toEqual([
      { name: "Iron Man", type: "CHARACTER", role: "FEATURED" },
    ]);
    expect(story?.parent?.issue?.series?.title).toBe("The Avengers");

    expect(validatedCreate.item.bundleItems).toHaveLength(1);
    const bundleItem = validatedCreate.item.bundleItems?.[0];
    expect(bundleItem?.rawTitle).toBe("Spider-Man #1");
    expect(bundleItem?.addinfo).toBe("Remittende");
    expect(bundleItem?.containedIssue?.number).toBe("1");
    expect(bundleItem?.containedIssue?.series?.title).toBe("Spider-Man");
  });
});

describe("validateDeleteIssueBody", () => {
  it("should_strip_detail_only_variants_when_validating_issue_delete_lookup", async () => {
    const result = await validateDeleteIssueBody({
      item: {
        id: "123",
        number: "1",
        format: null,
        variant: null,
        variants: null,
        series: {
          title: "Batman",
          volume: 1,
          publisher: {
            name: "Panini",
            us: null,
          },
        },
      },
    });

    expect((result.item as Record<string, unknown>).variants).toBeUndefined();
  });
});
