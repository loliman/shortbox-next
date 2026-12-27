import {
  buildArcSlug,
  sortArcIssuesChronologically,
} from "./reading-order-sync-service";

describe("reading-order-sync-service", () => {
  it("should build deterministic slugs for Marvel Wiki arcs", () => {
    expect(buildArcSlug("Civil War", "42")).toBe("civil-war-42");
    expect(buildArcSlug("X-Men: Krakoa Era", "105")).toBe("x-men-krakoa-era-105");
  });

  it("should sort arc issues chronologically by releaseDate, startYear, and issue number", () => {
    const sorted = sortArcIssuesChronologically([
      { id: "3", releaseDateMs: 2000, startYear: 2023, numberNumeric: 2 },
      { id: "1", releaseDateMs: 1000, startYear: 2023, numberNumeric: 1 },
      { id: "2", releaseDateMs: 1000, startYear: 2023, numberNumeric: 2 },
    ]);

    expect(sorted.map((i) => i.id)).toEqual(["1", "2", "3"]);
  });
});
