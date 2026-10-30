import { mapIssueToEditorDefaultValues } from "./defaultValues";

describe("mapIssueToEditorDefaultValues", () => {
  it("should_drop_detail_only_variant_fields_when_mapping_issue_edit_defaults", () => {
    const result = mapIssueToEditorDefaultValues(
      {
        id: "123",
        title: "Batman",
        number: "1",
        format: "Heft",
        variant: "",
        variants: null,
        series: {
          title: "Batman",
          volume: 1,
          publisher: {
            name: "Panini",
            us: false,
          },
        },
        stories: [],
      },
      false
    ) as unknown as Record<string, unknown>;

    expect(result.variants).toBeUndefined();
  });

  it("should_format_iso_releasedate_to_yyyy_mm_dd_for_editor", () => {
    const result = mapIssueToEditorDefaultValues(
      {
        id: "123",
        title: "Batman",
        number: "1",
        format: "Heft",
        releasedate: "2026-06-07T00:59:41.000Z",
        series: {
          title: "Batman",
          volume: 1,
          publisher: {
            name: "Panini",
            us: false,
          },
        },
      },
      false
    );

    expect(result.releasedate).toBe("2026-06-07");
  });

  it("should_map_gcdid_from_source_issue", () => {
    const result = mapIssueToEditorDefaultValues(
      {
        id: "123",
        title: "Spider-Man",
        number: "1",
        comicguideid: 5555,
        gcdid: 98765,
        series: {
          title: "Spider-Man",
          volume: 1,
          publisher: {
            name: "Panini",
            us: false,
          },
        },
      },
      true
    );

    expect(result.gcdid).toBe(98765);
    expect(result.comicguideid).toBe(5555);
  });

  it("should_normalize_empty_or_null_gcdid_when_mapping_values", () => {
    const result = mapIssueToEditorDefaultValues(
      {
        id: "123",
        title: "Spider-Man",
        number: "1",
        series: {
          title: "Spider-Man",
          volume: 1,
          publisher: {
            name: "Panini",
            us: false,
          },
        },
      },
      false
    );

    expect(result.gcdid).toBeUndefined();
  });

  it("should_preserve_story_appearances_even_when_story_individuals_are_empty", () => {
    const result = mapIssueToEditorDefaultValues(
      {
        id: "123",
        title: "Spider-Man",
        number: "1",
        series: {
          title: "Spider-Man",
          volume: 1,
          publisher: {
            name: "Panini",
            us: false,
          },
        },
        stories: [
          {
            number: 1,
            title: "Spider-Man!",
            exclusive: false,
            individuals: undefined,
            appearances: [
              { name: "Spider-Man", type: "CHARACTER", role: "PROTAGONIST" },
            ],
          },
        ],
      },
      false
    );

    expect(result.stories).toHaveLength(1);
    expect(result.stories[0]?.individuals).toBeUndefined();
    expect(result.stories[0]?.appearances).toEqual([
      { name: "Spider-Man", type: "CHARACTER", role: "PROTAGONIST" },
    ]);
  });

  it("should_filter_bundle_items_by_active_variant_id_when_editing_issue", () => {
    const result = mapIssueToEditorDefaultValues(
      {
        id: "123",
        title: "Sammelband",
        number: "1",
        format: "Softcover",
        variant: "B",
        variantId: "200",
        series: {
          title: "Sammelband",
          volume: 1,
          publisher: {
            name: "Panini",
            us: false,
          },
        },
        bundleItems: [
          {
            position: 1,
            rawTitle: "Heft A1",
            fkBundleVariant: "100",
            versionLabel: "A",
            addInfo: "",
            containedIssue: null,
          },
          {
            position: 1,
            rawTitle: "Heft B1",
            fkBundleVariant: "200",
            versionLabel: "B",
            addInfo: "Beilage",
            containedIssue: null,
          },
        ],
      },
      false
    );

    expect(result.bundleItems).toHaveLength(1);
    expect(result.bundleItems[0]?.rawTitle).toBe("Heft B1");
    expect(result.bundleItems[0]?.addInfo).toBe("Beilage");
  });
});
