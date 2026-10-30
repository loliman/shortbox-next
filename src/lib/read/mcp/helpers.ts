import { Prisma } from "@prisma/client";

export function formatPrice(
  price: number | Prisma.Decimal | null,
  currency: string | null | undefined,
): string | null {
  if (price == null) return null;
  const num = typeof price === "number" ? price : Number(price);
  return `${num.toFixed(2)} ${currency ?? "EUR"}`;
}

export function formatDate(date: Date | null | undefined): string | null {
  return date?.toISOString().slice(0, 10) ?? null;
}

export function buildPublisherWhere(pattern: string | undefined, original: boolean | undefined) {
  return {
    ...(original != null ? { original } : {}),
    ...(pattern
      ? { name: { contains: pattern, mode: "insensitive" as const } }
      : {}),
  };
}

/** Preferred variant select (first by format ASC, variantLabel ASC). */
export const preferredVariantSelect = {
  orderBy: [{ format: "asc" as const }, { variantLabel: "asc" as const }, { id: "asc" as const }],
  select: {
    id: true,
    format: true,
    variantLabel: true,
    releaseDate: true,
    collected: true,
    price: true,
    currency: true,
    pages: true,
    isbn: true,
  },
};
