import { parsePaniniProductCode } from "./paniniCode";

describe("parsePaniniProductCode", () => {
  it("should_return_null_when_input_is_empty_or_null", () => {
    expect(parsePaniniProductCode(null)).toBeNull();
    expect(parsePaniniProductCode(undefined)).toBeNull();
    expect(parsePaniniProductCode("   ")).toBeNull();
  });

  it("should_extract_family_and_number_when_standard_panini_code_is_given", () => {
    expect(parsePaniniProductCode(" damSm010 ")).toEqual({
      code: "DAMSM010",
      family: "DAMSM",
      number: 10,
      variantSuffix: null,
    });
    expect(parsePaniniProductCode("DDCPB295")).toEqual({
      code: "DDCPB295",
      family: "DDCPB",
      number: 295,
      variantSuffix: null,
    });
  });

  it("should_preserve_numeric_volume_in_family_when_code_has_more_than_three_digits", () => {
    expect(parsePaniniProductCode("DPUN11001")).toEqual({
      code: "DPUN11001",
      family: "DPUN11",
      number: 1,
      variantSuffix: null,
    });
    expect(parsePaniniProductCode("D100M072")).toEqual({
      code: "D100M072",
      family: "D100M",
      number: 72,
      variantSuffix: null,
    });
  });

  it("should_extract_variant_suffix_when_present", () => {
    expect(parsePaniniProductCode("DAMSM010C")).toEqual({
      code: "DAMSM010C",
      family: "DAMSM",
      number: 10,
      variantSuffix: "C",
    });
    expect(parsePaniniProductCode("DDCPB295CV2")).toEqual({
      code: "DDCPB295CV2",
      family: "DDCPB",
      number: 295,
      variantSuffix: "CV2",
    });
    expect(parsePaniniProductCode("DDCHC132OEX")).toEqual({
      code: "DDCHC132OEX",
      family: "DDCHC",
      number: 132,
      variantSuffix: "OEX",
    });
  });

  it("should_return_code_without_family_or_number_when_format_is_non_standard", () => {
    expect(parsePaniniProductCode("SPECIAL-EDITION")).toEqual({
      code: "SPECIAL-EDITION",
      family: null,
      number: null,
      variantSuffix: null,
    });
  });
});
