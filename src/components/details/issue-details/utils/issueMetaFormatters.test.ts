import {
  formatReleaseDate,
  toIsbn10,
  toIsbn13,
  toShortboxDate,
} from "./issueMetaFormatters";

describe("issueMetaFormatters", () => {
  it("should_return_empty_string_when_release_date_is_missing_or_invalid", () => {
    expect(formatReleaseDate(null)).toBe("");
    expect(formatReleaseDate(undefined)).toBe("");
    expect(formatReleaseDate("")).toBe("");
    expect(formatReleaseDate("invalid-date")).toBe("");
  });

  it("should_format_full_dates_month_only_and_year_only_release_dates", () => {
    expect(formatReleaseDate(new Date(2024, 2, 15))).toBe("15. März 2024");
    expect(formatReleaseDate(new Date(2024, 10, 1))).toBe("November 2024");
    expect(formatReleaseDate(new Date(1998, 0, 1))).toBe("1998");
  });

  it("should_convert_dd_mm_yyyy_strings_via_toShortboxDate", () => {
    expect(toShortboxDate("01.01.2020")).toBe("2020");
    expect(toShortboxDate("01.05.2020")).toBe("Mai 2020");
    expect(toShortboxDate("12.12.2020")).toBe("12. Dezember 2020");
  });

  it("should_convert_between_isbn10_and_isbn13", () => {
    expect(toIsbn13("3866070063")).toBe("978-3-86607-006-6");
    expect(toIsbn10("9783866070066")).toBe("3-86607-006-3");
  });
});
