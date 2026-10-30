import { buildIssueMutationVariables } from "./payload";
import { validateCreateIssueBody, validateEditIssueBody } from "../../../../lib/api/issue-body";
import type { IssueEditorFormValues } from "./types";

describe("buildIssueMutationVariables -> API schema round-trip", () => {
  it("should_preserve_stories_translators_appearances_parts_bundle_items_and_external_ids_on_round_trip", async () => {
    const formValues: IssueEditorFormValues = {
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
      price: "29,00",
      currency: "EUR",
      isbn: "9783741612345",
      limitation: "333",
      comicguideid: 112233,
      gcdid: 445566,
      addinfo: "Sonderausgabe",
      cover: "",
      individuals: [],
      copyBatch: { enabled: false, count: 1, prefix: "" },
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
          addInfo: "Remittende",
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
    };

    const createPayload = buildIssueMutationVariables(formValues, false);
    const validatedCreate = await validateCreateIssueBody(createPayload);

    expect(validatedCreate.item.comicguideid).toBe(112233);
    expect(validatedCreate.item.gcdid).toBe(445566);
    expect(validatedCreate.item.variantId).toBe("789");
    expect(validatedCreate.item.stories?.[0]?.individuals).toEqual([
      { name: "Michael Strittmatter", type: ["TRANSLATOR"] },
    ]);
    expect(validatedCreate.item.stories?.[0]?.appearances).toEqual([
      { name: "Iron Man", type: "CHARACTER", role: "FEATURED" },
    ]);
    expect(validatedCreate.item.bundleItems?.[0]?.addinfo).toBe("Remittende");
    expect(validatedCreate.item.bundleItems?.[0]?.containedIssue?.format).toBe("Heft");
    expect(validatedCreate.item.bundleItems?.[0]?.containedIssue?.variant).toBe("A");

    // Verify no top-level or story-level keys emitted by buildIssueMutationVariables are stripped
    const inputItemKeys = Object.keys(createPayload.item).filter(
      (key) => createPayload.item[key] !== undefined
    );
    for (const key of inputItemKeys) {
      expect(validatedCreate.item).toHaveProperty(key);
    }

    const editPayload = buildIssueMutationVariables(formValues, true, "555");
    const validatedEdit = await validateEditIssueBody({
      old: editPayload.item,
      item: editPayload.item,
    });
    expect(validatedEdit.item.id).toBe("555");
    expect(validatedEdit.item.stories?.[0]?.part).toBe("1/2");
    expect(validatedEdit.item.bundleItems?.[0]?.containedIssue?.series?.title).toBe("Spider-Man");
  });
});
