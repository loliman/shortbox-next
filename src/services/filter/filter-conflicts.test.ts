import { resolveFilterConflicts } from "./filter-conflicts";

describe("resolveFilterConflicts", () => {
  it("should_prioritize_positive_flag_when_both_positive_and_negative_are_set", () => {
    const result = resolveFilterConflicts({
      firstPrint: true,
      notFirstPrint: true,
    });
    expect(result.firstPrint).toBe(true);
    expect(result.notFirstPrint).toBe(false);
  });

  it("should_keep_negative_flag_when_only_negative_is_set", () => {
    const result = resolveFilterConflicts({
      firstPrint: false,
      notFirstPrint: true,
    });
    expect(result.firstPrint).toBe(false);
    expect(result.notFirstPrint).toBe(true);
  });

  it("should_prioritize_onlyCollected_over_other_collection_modes", () => {
    const result = resolveFilterConflicts({
      onlyCollected: true,
      onlyNotCollectedNoOwnedVariants: true,
      onlyNotCollected: true,
    });
    expect(result.onlyCollected).toBe(true);
    expect(result.onlyNotCollectedNoOwnedVariants).toBe(false);
    expect(result.onlyNotCollected).toBe(false);
  });
});
