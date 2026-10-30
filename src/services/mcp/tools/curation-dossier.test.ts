import {
  normalizeCurationString,
  sanitizeComparisonTitle,
} from "../../../lib/read/mcp-curation-sources-read";

describe("mcp-curation-sources-read normalization", () => {
  it("should normalize strings case-insensitively and collapse whitespace", () => {
    expect(normalizeCurationString("  Spider - Man  ")).toBe("spider - man");
    expect(normalizeCurationString("DIE   SPINNE")).toBe("die spinne");
    expect(normalizeCurationString(null)).toBe("");
  });

  it("should sanitize comparison titles by stripping quotes and outer noise", () => {
    expect(sanitizeComparisonTitle('"Der Tag der Abrechnung"')).toBe("der tag der abrechnung");
    expect(sanitizeComparisonTitle('„Im Netz der Spinne“')).toBe("im netz der spinne");
    expect(sanitizeComparisonTitle("'Kraven greift an'")).toBe("kraven greift an");
  });

  it("should consider identical titles after normalization as consensus", () => {
    const t1 = sanitizeComparisonTitle("Der Goblin kehrt zurück!");
    const t2 = sanitizeComparisonTitle('  "der goblin kehrt zurück!"  ');
    expect(t1).toBe(t2);
  });

  it("should_normalize_german_orthography_ampersands_outer_brackets_and_part_counters_per_agents_md", () => {
    expect(sanitizeComparisonTitle("Dreißig")).toBe(sanitizeComparisonTitle("Dreissig"));
    expect(sanitizeComparisonTitle("(Tot - Teil 2)")).toBe(sanitizeComparisonTitle("Tot, Teil 2"));
    expect(sanitizeComparisonTitle("Blitz & Donner")).toBe(sanitizeComparisonTitle("Blitz und Donner"));
    expect(sanitizeComparisonTitle("Teil eins")).toBe(sanitizeComparisonTitle("Teil 1"));
    expect(sanitizeComparisonTitle("Kapitel zwei (1/2)")).toBe(sanitizeComparisonTitle("Kapitel 2"));
    expect(sanitizeComparisonTitle("Spider-Man's Rache")).toBe(sanitizeComparisonTitle("Spider-Mans Rache"));
    expect(normalizeCurationString("Michael Strittmater")).toBe(
      normalizeCurationString("Michael Strittmatter")
    );
  });
});
