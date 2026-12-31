import {
  DEFAULT_DIRECTION,
  DEFAULT_ORDER,
  getListingDirection,
  getListingOrder,
  getListingView,
} from "./listingQuery";

describe("listingQuery defaults", () => {
  it("should default order to releasedate DESC and view to gallery", () => {
    expect(DEFAULT_ORDER).toBe("releasedate");
    expect(DEFAULT_DIRECTION).toBe("DESC");
    expect(getListingOrder(undefined)).toBe("releasedate");
    expect(getListingDirection(undefined)).toBe("DESC");
    expect(getListingView(undefined)).toBe("gallery");
  });

  it("should return strip view only when explicitly requested or defaulted", () => {
    expect(getListingView({ view: "strip" })).toBe("strip");
    expect(getListingView({ view: "gallery" })).toBe("gallery");
    expect(getListingView(undefined, "strip")).toBe("strip");
    expect(getListingView({ view: "gallery" }, "strip")).toBe("gallery");
  });
});
