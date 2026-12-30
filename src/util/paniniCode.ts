export interface ParsedPaniniProductCode {
  code: string;
  family: string | null;
  number: number | null;
  variantSuffix: string | null;
}

const THREE_DIGIT_PANINI_CODE_RE = /^([A-Z][A-Z0-9]*?)(\d{3})(CV\d*|V\d*|OEX|[A-Z])?$/;
const SHORT_PANINI_CODE_RE = /^([A-Z][A-Z0-9]*?)(\d{1,2})(CV\d*|V\d*|OEX|[A-Z])?$/;

/**
 * Normalizes a raw Panini/publisher product code and extracts its code family and issue number.
 * Preserves numeric volume prefixes inside the family (e.g. DPUN11001 -> family "DPUN11", number 1).
 */
export function parsePaniniProductCode(
  rawCode?: string | null
): ParsedPaniniProductCode | null {
  const normalized = typeof rawCode === "string" ? rawCode.trim().toUpperCase() : "";
  if (!normalized) return null;

  const match =
    THREE_DIGIT_PANINI_CODE_RE.exec(normalized) ?? SHORT_PANINI_CODE_RE.exec(normalized);
  if (!match) {
    return {
      code: normalized,
      family: null,
      number: null,
      variantSuffix: null,
    };
  }

  const family = match[1] || null;
  const parsedNumber = Number.parseInt(match[2] ?? "", 10);
  const variantSuffix = match[3] || null;

  return {
    code: normalized,
    family,
    number: Number.isFinite(parsedNumber) ? parsedNumber : null,
    variantSuffix,
  };
}
