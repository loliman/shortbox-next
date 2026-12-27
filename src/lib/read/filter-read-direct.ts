import "server-only";

import { Prisma } from "@prisma/client";
import type { Filter, NumberFilter } from "../../types/query-data";

export type RuntimeFilter = Filter & {
  noComicguideId?: boolean;
  noContent?: boolean;
  firstPrint?: boolean;
  notFirstPrint?: boolean;
  onlyPrint?: boolean;
  notOnlyPrint?: boolean;
  onlyTb?: boolean;
  notOnlyTb?: boolean;
  exclusive?: boolean;
  notExclusive?: boolean;
  reprint?: boolean;
  notReprint?: boolean;
  otherOnlyTb?: boolean;
  notOtherOnlyTb?: boolean;
  noPrint?: boolean;
  notNoPrint?: boolean;
  onlyOnePrint?: boolean;
  notOnlyOnePrint?: boolean;
  onlyCollected?: boolean;
  onlyNotCollected?: boolean;
  onlyNotCollectedNoOwnedVariants?: boolean;
  numbers?: Array<(NumberFilter & { variant?: string | null }) | null>;
  individuals?: Array<{
    name?: string | null;
    type?: Array<string | null> | string | null;
  } | null>;
  contentFilterMode?: "and" | "or";
  crossExclusive?: boolean;
  onlyIssuesWithMultipleCollectedVariants?: boolean;
  onlyNeededByRules?: boolean;
  onlyNotNeededByRules?: boolean;
  onlyIncompleteSeries?: boolean;
  onlyUnownedPublisherFirstPrints?: boolean;
  onlySellingList?: boolean;
  onlyFirstOfMonthRelease?: boolean;
};

const TRANSLATOR_INDIVIDUAL_TYPE = "TRANSLATOR";
const NUMERIC_PATTERN = /^[0-9]+(\.[0-9]+)?$/;
const COMPARE_OPERATORS = new Set(["=", ">", ">=", "<", "<="]);

const supportedDirectFilterKeys = new Set([
  "us",
  "formats",
  "releasedates",
  "withVariants",
  "onlyCollected",
  "onlyNotCollected",
  "publishers",
  "series",
  "noComicguideId",
  "noContent",
  "arcs",
  "appearances",
  "realities",
  "genres",
  "firstPrint",
  "notFirstPrint",
  "onlyPrint",
  "notOnlyPrint",
  "onlyTb",
  "notOnlyTb",
  "exclusive",
  "notExclusive",
  "reprint",
  "notReprint",
  "otherOnlyTb",
  "notOtherOnlyTb",
  "noPrint",
  "notNoPrint",
  "onlyOnePrint",
  "notOnlyOnePrint",
  "numbers",
  "individuals",
  "onlyDoubleTripplePublisherCollected",
  "onlyNotCollectedNoOwnedVariants",
  "onlyIssuesWithMultipleCollectedVariants",
  "onlyNeededByRules",
  "onlyNotNeededByRules",
  "onlyIncompleteSeries",
  "onlyUnownedPublisherFirstPrints",
  "onlySellingList",
  "onlyFirstOfMonthRelease",
  "crossPublishers",
  "crossSeries",
  "crossNumber",
  "crossVolume",
  "crossStartYear",
  "crossEndYear",
  "contentFilterMode",
  "crossExclusive",
]);

function dedupeTerms(values: string[]) {
  return values
    .map((value) => value.trim())
    .filter((value, index, allValues) => value.length > 0 && allValues.indexOf(value) === index);
}

function splitFilterTerms(value: string | null | undefined): string[] {
  if (!value) return [];
  return dedupeTerms(value.split("||"));
}

function extractArcTerms(filter: RuntimeFilter) {
  return Array.isArray(filter.arcs)
    ? dedupeTerms(
        filter.arcs.map((arc) => readTextValue(arc?.title)).filter((arc) => arc.length > 0)
      )
    : splitFilterTerms(filter.arcs as string | null | undefined);
}

function extractAppearanceTerms(filter: RuntimeFilter) {
  return Array.isArray(filter.appearances)
    ? dedupeTerms(
        filter.appearances
          .map((appearance) => readTextValue(appearance?.name))
          .filter((appearance) => appearance.length > 0)
      )
    : splitFilterTerms(filter.appearances as string | null | undefined);
}

function extractRealityTerms(filter: RuntimeFilter) {
  return Array.isArray(filter.realities)
    ? dedupeTerms(
        filter.realities
          .map((reality) => readTextValue(reality?.name))
          .filter((reality) => reality.length > 0)
      )
    : splitFilterTerms(filter.realities as string | null | undefined);
}

function readDirectFormats(filter: RuntimeFilter) {
  return (filter.formats || [])
    .map((format) => readTextValue(format))
    .filter((format) => format.length > 0);
}

function readDirectPublisherNames(filter: RuntimeFilter) {
  return (filter.publishers || [])
    .map((publisher) => readTextValue(publisher?.name))
    .filter((name) => name.length > 0);
}

function readDirectSeriesConditions(filter: RuntimeFilter) {
  return (filter.series || [])
    .map((series) => {
      const title = readTextValue(series?.title);
      if (!title) return null;
      const rawVolume = series?.volume;
      const hasVolume =
        rawVolume !== undefined &&
        rawVolume !== null &&
        String(rawVolume).trim() !== "" &&
        Number.isFinite(Number(rawVolume));
      return { title, volume: hasVolume ? BigInt(Number(rawVolume)) : null };
    })
    .filter((entry): entry is { title: string; volume: bigint | null } => Boolean(entry));
}

function buildArcTermIssueWhere(term: string, us: boolean): Prisma.IssueWhereInput {
  if (term.includes("*")) {
    const parts = term
      .split("*")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 0) return {};
    return {
      AND: parts.map((part) => buildArcTermIssueWhere(part, us)),
    };
  }

  if (us) {
    return {
      arcs: {
        some: {
          arc: {
            title: {
              contains: term,
              mode: "insensitive",
            },
          },
        },
      },
    };
  }

  return {
    stories: {
      some: {
        parent: {
          issue: {
            arcs: {
              some: {
                arc: {
                  title: {
                    contains: term,
                    mode: "insensitive",
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}

function buildAppearanceTermIssueWhere(term: string, us: boolean): Prisma.IssueWhereInput {
  if (term.includes("*")) {
    const parts = term
      .split("*")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 0) return {};
    return {
      AND: parts.map((part) => buildAppearanceTermIssueWhere(part, us)),
    };
  }

  return {
    OR: [
      {
        stories: {
          some: {
            appearances: {
              some: {
                appearance: {
                  name: {
                    contains: term,
                    mode: "insensitive",
                  },
                },
              },
            },
          },
        },
      },
      {
        stories: {
          some: {
            children: {
              some: {
                appearances: {
                  some: {
                    appearance: {
                      name: {
                        contains: term,
                        mode: "insensitive",
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      ...(us
        ? []
        : [
            {
              stories: {
                some: {
                  parent: {
                    appearances: {
                      some: {
                        appearance: {
                          name: {
                            contains: term,
                            mode: "insensitive",
                          },
                        },
                      },
                    },
                  },
                },
              },
            } satisfies Prisma.IssueWhereInput,
          ]),
    ],
  };
}

function buildRealityTermIssueWhere(term: string, us: boolean): Prisma.IssueWhereInput {
  if (term.includes("*")) {
    const parts = term
      .split("*")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 0) return {};
    return {
      AND: parts.map((part) => buildRealityTermIssueWhere(part, us)),
    };
  }

  const marker = `(${term})`;
  return {
    OR: [
      {
        stories: {
          some: {
            appearances: {
              some: {
                appearance: {
                  name: {
                    contains: marker,
                    mode: "insensitive",
                  },
                },
              },
            },
          },
        },
      },
      {
        stories: {
          some: {
            children: {
              some: {
                appearances: {
                  some: {
                    appearance: {
                      name: {
                        contains: marker,
                        mode: "insensitive",
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      ...(us
        ? []
        : [
            {
              stories: {
                some: {
                  parent: {
                    appearances: {
                      some: {
                        appearance: {
                          name: {
                            contains: marker,
                            mode: "insensitive",
                          },
                        },
                      },
                    },
                  },
                },
              },
            } satisfies Prisma.IssueWhereInput,
          ]),
    ],
  };
}

function applyFormatsFilter(and: Prisma.IssueWhereInput[], filter: RuntimeFilter) {
  const formats = readDirectFormats(filter);
  if (formats.length > 0) {
    and.push({
      variants: {
        some: {
          OR: formats.map((f) => ({
            format: {
              equals: f,
              mode: "insensitive" as const,
            },
          })),
        },
      },
    });
  }
}

function applyVariantFilter(and: Prisma.IssueWhereInput[], filter: RuntimeFilter) {
  if (!filter.withVariants || filter.onlyCollected) return;
  and.push({
    variants: {
      some: {
        NOT: [
          { variantLabel: null },
          { variantLabel: "" },
        ],
      },
    },
  });
}

function applyCollectedFilters(and: Prisma.IssueWhereInput[], filter: RuntimeFilter) {
  if (filter.onlyCollected || filter.onlyDoubleTripplePublisherCollected) {
    and.push({
      variants: {
        some: { collected: true },
      },
    });
  }
  if (filter.onlyNotCollected) {
    and.push({
      variants: {
        none: { collected: true },
      },
    });
  }
  if (filter.onlyNotCollectedNoOwnedVariants) {
    and.push({
      noOwnedVariants: true,
    });
  }
  if (filter.onlyDoubleTripplePublisherCollected) {
    and.push({
      doublePublisherCollected: true,
    });
  }
}

function applyPublisherFilter(and: Prisma.IssueWhereInput[], filter: RuntimeFilter) {
  const publisherNames = readDirectPublisherNames(filter);
  if (publisherNames.length === 0) return;

  const conditions = publisherNames
    .map((name) => {
      if (name.includes("*")) {
        const parts = name
          .split("*")
          .map((p) => p.trim())
          .filter(Boolean);
        if (parts.length === 0) return null;
        return {
          AND: parts.map((part) => ({
            series: {
              publisher: {
                name: {
                  contains: part,
                  mode: "insensitive" as const,
                },
              },
            },
          })),
        };
      } else {
        return {
          series: {
            publisher: {
              name: {
                equals: name,
                mode: "insensitive" as const,
              },
            },
          },
        };
      }
    })
    .filter(Boolean) as Prisma.IssueWhereInput[];

  if (conditions.length === 0) return;
  if (conditions.length === 1) {
    and.push(conditions[0]);
  } else {
    and.push({ OR: conditions });
  }
}

function applySeriesFilter(and: Prisma.IssueWhereInput[], filter: RuntimeFilter) {
  const seriesConditions = readDirectSeriesConditions(filter);
  if (seriesConditions.length === 0) return;

  const conditions = seriesConditions
    .map((series) => {
      const title = series.title;
      const volume = series.volume;

      if (title.includes("*")) {
        const parts = title
          .split("*")
          .map((p) => p.trim())
          .filter(Boolean);
        if (parts.length === 0) return null;

        const titleConditions: Prisma.IssueWhereInput[] = parts.map((part) => ({
          series: {
            title: {
              contains: part,
              mode: "insensitive" as const,
            },
          },
        }));

        if (volume !== null && volume !== undefined) {
          return {
            AND: [
              ...titleConditions,
              {
                series: {
                  volume,
                },
              },
            ],
          };
        }
        return titleConditions.length === 1 ? titleConditions[0] : { AND: titleConditions };
      } else {
        return {
          series: {
            title: {
              equals: title,
              mode: "insensitive" as const,
            },
            ...(volume !== null && volume !== undefined ? { volume } : {}),
          },
        };
      }
    })
    .filter(Boolean) as Prisma.IssueWhereInput[];

  if (conditions.length === 0) return;
  if (conditions.length === 1) {
    and.push(conditions[0]);
  } else {
    and.push({ OR: conditions });
  }
}

function applyDirectTermFilters(and: Prisma.IssueWhereInput[], filter: RuntimeFilter) {
  const us = Boolean(filter.us);
  const arcTerms = extractArcTerms(filter);
  if (arcTerms.length > 0) {
    and.push({ AND: arcTerms.map((term) => buildArcTermIssueWhere(term, us)) });
  }

  const appearanceTerms = extractAppearanceTerms(filter);
  if (appearanceTerms.length > 0) {
    and.push({ AND: appearanceTerms.map((term) => buildAppearanceTermIssueWhere(term, us)) });
  }

  const realityTerms = extractRealityTerms(filter);
  if (realityTerms.length > 0) {
    and.push({ AND: realityTerms.map((term) => buildRealityTermIssueWhere(term, us)) });
  }
}

function parseFilterDate(raw: string | null | undefined): Date | null {
  const value = readTextValue(raw);
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0));
}

function endOfDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999));
}

function hasUnsupportedFilterState(filter: RuntimeFilter) {
  if (
    filter.crossPublishers?.length ||
    filter.crossSeries?.length ||
    filter.crossNumber ||
    filter.crossVolume ||
    filter.crossStartYear ||
    filter.crossEndYear
  ) {
    return true;
  }
  return false;
}

function normalizeCompareOperator(value: unknown): "=" | ">" | ">=" | "<" | "<=" {
  const compare = readTextValue(value);
  if (COMPARE_OPERATORS.has(compare)) {
    return compare as "=" | ">" | ">=" | "<" | "<=";
  }
  return "=";
}

function buildLexicalNumberRange(
  raw: string,
  compare: "=" | ">" | ">=" | "<" | "<="
): Prisma.IssueWhereInput {
  if (compare === "=") {
    return { OR: [{ number: raw }, { legacyNumber: raw }] };
  }

  const condition = (op: Exclude<typeof compare, "=">) => {
    switch (op) {
      case ">":
        return { gt: raw };
      case ">=":
        return { gte: raw };
      case "<":
        return { lt: raw };
      case "<=":
        return { lte: raw };
    }
  };

  return {
    OR: [
      { number: condition(compare) },
      { legacyNumber: condition(compare) },
    ],
  };
}

function buildNumericNumberRange(
  numericValue: string,
  compare: "=" | ">" | ">=" | "<" | "<="
): Prisma.IssueWhereInput {
  const decimal = new Prisma.Decimal(numericValue);
  if (compare === "=") {
    return { OR: [{ numberNumeric: decimal }, { legacyNumberNumeric: decimal }] };
  }

  const condition = (op: Exclude<typeof compare, "=">) => {
    switch (op) {
      case ">":
        return { gt: decimal };
      case ">=":
        return { gte: decimal };
      case "<":
        return { lt: decimal };
      case "<=":
        return { lte: decimal };
    }
  };

  return {
    OR: [
      { numberNumeric: condition(compare) },
      { legacyNumberNumeric: condition(compare) },
    ],
  };
}

function buildNumbersClause(
  entry: NonNullable<RuntimeFilter["numbers"]>[number]
): Prisma.IssueWhereInput | null {
  const raw = readTextValue(entry?.number);
  if (!raw) return null;

  const compare = normalizeCompareOperator(entry?.compare);
  const variant =
    entry && typeof entry === "object" && "variant" in entry
      ? readTextValue((entry as { variant?: unknown }).variant)
      : "";

  const isNumericValue = NUMERIC_PATTERN.test(raw);
  const numberPart =
    compare === "="
      ? buildLexicalNumberRange(raw, compare)
      : isNumericValue
        ? buildNumericNumberRange(raw, compare)
        : buildLexicalNumberRange(raw, compare);

  if (variant.length === 0) return numberPart;
  return {
    AND: [
      numberPart,
      {
        variants: {
          some: {
            variantLabel: variant,
          },
        },
      },
    ],
  };
}

function applyNumbersFilter(and: Prisma.IssueWhereInput[], filter: RuntimeFilter) {
  if (!Array.isArray(filter.numbers) || filter.numbers.length === 0) return;
  const eqClauses: Prisma.IssueWhereInput[] = [];
  for (const entry of filter.numbers) {
    const clause = buildNumbersClause(entry);
    if (!clause) continue;
    const compare = normalizeCompareOperator(entry?.compare);
    if (compare === "=") {
      eqClauses.push(clause);
    } else {
      and.push(clause);
    }
  }
  if (eqClauses.length === 1) {
    and.push(eqClauses[0]);
  } else if (eqClauses.length > 1) {
    and.push({ OR: eqClauses });
  }
}

function normalizeIndividualTypes(rawType: unknown): string[] {
  const collected: unknown[] = Array.isArray(rawType) ? rawType : rawType != null ? [rawType] : [];
  return dedupeTerms(
    collected
      .filter((entry): entry is string => typeof entry === "string")
      .map((entry) => entry.trim().toUpperCase())
      .filter((entry) => entry.length > 0)
  );
}

function buildIndividualBranches(name: string, types: string[]): Prisma.StoryWhereInput[] {
  const branches: Prisma.StoryWhereInput[] = [];

  const individualFilter = name.includes("*")
    ? {
        AND: name
          .split("*")
          .map((p) => p.trim())
          .filter(Boolean)
          .map((part) => ({
            name: {
              contains: part,
              mode: "insensitive" as const,
            },
          })),
      }
    : { name };

  if (types.length === 0) {
    branches.push({ individuals: { some: { individual: individualFilter } } });
    branches.push({ parent: { individuals: { some: { individual: individualFilter } } } });
    return branches;
  }

  const includesTranslator = types.includes(TRANSLATOR_INDIVIDUAL_TYPE);
  const nonTranslatorTypes = types.filter((type) => type !== TRANSLATOR_INDIVIDUAL_TYPE);

  if (includesTranslator) {
    branches.push({
      individuals: {
        some: {
          individual: individualFilter,
          type: { equals: TRANSLATOR_INDIVIDUAL_TYPE, mode: "insensitive" },
        },
      },
    });
  }

  if (nonTranslatorTypes.length > 0) {
    const linkClause = {
      individual: individualFilter,
      type: { in: nonTranslatorTypes, mode: "insensitive" as const },
    };
    branches.push({ parent: { individuals: { some: linkClause } } });
    branches.push({ parent: null, individuals: { some: linkClause } });
  }

  return branches;
}

function applyIndividualsFilter(and: Prisma.IssueWhereInput[], filter: RuntimeFilter) {
  if (!Array.isArray(filter.individuals) || filter.individuals.length === 0) return;

  for (const entry of filter.individuals) {
    const name = readTextValue(entry?.name);
    if (!name) continue;

    const types = normalizeIndividualTypes(entry?.type);
    const branches = buildIndividualBranches(name, types);
    if (branches.length === 0) continue;

    and.push({ stories: { some: { OR: branches } } });
  }
}

function readGenreTerms(filter: RuntimeFilter): string[] {
  if (!Array.isArray(filter.genres)) return [];
  return dedupeTerms(
    filter.genres
      .map((genre) => (typeof genre === "string" ? genre : ""))
      .filter((genre) => genre.trim().length > 0)
  );
}

function applyGenresFilter(and: Prisma.IssueWhereInput[], filter: RuntimeFilter) {
  const terms = readGenreTerms(filter);
  if (terms.length === 0) return;
  and.push({
    AND: terms.map((term) => {
      if (term.includes("*")) {
        const parts = term
          .split("*")
          .map((p) => p.trim())
          .filter(Boolean);
        return {
          series: {
            genres: {
              some: {
                AND: parts.map((part) => ({
                  genre: { contains: part, mode: "insensitive" as const },
                })),
              },
            },
          },
        };
      }
      return {
        series: {
          genres: {
            some: {
              genre: { contains: term, mode: "insensitive" as const },
            },
          },
        },
      };
    }),
  });
}

function applyStoryFlagFilters(and: Prisma.IssueWhereInput[], filter: RuntimeFilter) {
  const us = Boolean(filter.us);
  const contentFilterMode = filter.contentFilterMode || "or";
  const positiveConditions: Prisma.IssueWhereInput[] = [];

  if (us) {
    if (filter.firstPrint) positiveConditions.push({ stories: { some: { firstApp: true } } });
    if (filter.onlyPrint) positiveConditions.push({ stories: { some: { onlyApp: true } } });
    if (filter.onlyTb) positiveConditions.push({ stories: { some: { onlyTb: true } } });
    if (filter.exclusive) positiveConditions.push({ stories: { some: { fkParent: null } } });
    if (filter.reprint) {
      positiveConditions.push({
        stories: {
          some: {},
          none: { firstApp: true },
        },
      });
    }
    if (filter.otherOnlyTb) positiveConditions.push({ stories: { some: { otherOnlyTb: true } } });
    if (filter.noPrint) positiveConditions.push({ stories: { none: { children: { some: {} } } } });
    if (filter.onlyOnePrint) positiveConditions.push({ stories: { some: { onlyOnePrint: true } } });

    if (filter.notFirstPrint) and.push({ stories: { none: { firstApp: true } } });
    if (filter.notOnlyPrint) and.push({ stories: { none: { onlyApp: true } } });
    if (filter.notOnlyTb) and.push({ stories: { none: { onlyTb: true } } });
    if (filter.notExclusive) and.push({ stories: { none: { fkParent: null } } });
    if (filter.notReprint) {
      and.push({
        OR: [
          { stories: { none: {} } },
          { stories: { some: { firstApp: true } } },
        ],
      });
    }
    if (filter.notOtherOnlyTb) and.push({ stories: { none: { otherOnlyTb: true } } });
    if (filter.notNoPrint) and.push({ stories: { some: { children: { some: {} } } } });
    if (filter.notOnlyOnePrint) and.push({ stories: { none: { onlyOnePrint: true } } });
  } else {
    if (filter.firstPrint) positiveConditions.push({ hasFirstPrint: true });
    if (filter.onlyPrint) positiveConditions.push({ hasOnlyPrint: true });
    if (filter.onlyTb) positiveConditions.push({ hasOnlyTb: true });
    if (filter.exclusive) positiveConditions.push({ hasExclusiveStory: true });
    if (filter.reprint) positiveConditions.push({ isReprintOnly: true });
    if (filter.otherOnlyTb) positiveConditions.push({ hasOtherOnlyTb: true });
    if (filter.noPrint) positiveConditions.push({ hasPrintStory: false });
    if (filter.onlyOnePrint) positiveConditions.push({ hasOnlyOnePrint: true });

    if (filter.notFirstPrint) and.push({ hasFirstPrint: false });
    if (filter.notOnlyPrint) and.push({ hasOnlyPrint: false });
    if (filter.notOnlyTb) and.push({ hasOnlyTb: false });
    if (filter.notExclusive) and.push({ hasExclusiveStory: false });
    if (filter.notReprint) and.push({ isReprintOnly: false });
    if (filter.notOtherOnlyTb) and.push({ hasOtherOnlyTb: false });
    if (filter.notNoPrint) and.push({ hasPrintStory: true });
    if (filter.notOnlyOnePrint) and.push({ hasOnlyOnePrint: false });
  }

  if (positiveConditions.length > 0) {
    if (contentFilterMode === "or" && positiveConditions.length > 1) {
      and.push({ OR: positiveConditions });
    } else {
      and.push(...positiveConditions);
    }
  }
}

export function buildDirectIssueFilterWhere(
  filter: unknown
): Prisma.IssueWhereInput | null {
  if (!filter || typeof filter !== "object") return null;

  const filterObj = filter as Record<string, unknown>;

  if ("operator" in filterObj && Array.isArray(filterObj.operands)) {
    const compiledOperands = filterObj.operands
      .map(buildDirectIssueFilterWhere)
      .filter(Boolean) as Prisma.IssueWhereInput[];

    if (compiledOperands.length === 0) return null;
    if (filterObj.operator === "or") {
      return { OR: compiledOperands };
    } else {
      return { AND: compiledOperands };
    }
  }

  const runtimeFilter = filter as RuntimeFilter;
  if (hasUnsupportedFilterState(runtimeFilter)) return null;

  const unknownKeys = Object.keys(runtimeFilter).filter(
    (key) => runtimeFilter[key as keyof RuntimeFilter] !== undefined && !supportedDirectFilterKeys.has(key)
  );
  if (unknownKeys.length > 0) return null;

  const and: Prisma.IssueWhereInput[] = [
    {
      series: {
        publisher: {
          original: Boolean(runtimeFilter.us),
        },
      },
    },
  ];

  applyFormatsFilter(and, runtimeFilter);
  and.push(...buildReleaseDateWhereClauses(runtimeFilter.releasedates));
  applyVariantFilter(and, runtimeFilter);
  applyCollectedFilters(and, runtimeFilter);
  applyPublisherFilter(and, runtimeFilter);
  applySeriesFilter(and, runtimeFilter);
  applyGenresFilter(and, runtimeFilter);
  applyStoryFlagFilters(and, runtimeFilter);
  applyNumbersFilter(and, runtimeFilter);
  applyIndividualsFilter(and, runtimeFilter);

  if (runtimeFilter.noComicguideId) {
    and.push({
      variants: {
        some: {
          OR: [{ comicGuideId: null }, { comicGuideId: BigInt(0) }],
        },
      },
    });
  }

  if (runtimeFilter.noContent) {
    and.push({
      stories: {
        none: {},
      },
    });
  }

  applyDirectTermFilters(and, runtimeFilter);

  return and.length === 1 ? and[0] : { AND: and };
}

function buildReleaseDateWhereClauses(
  releasedates: RuntimeFilter["releasedates"]
): Prisma.IssueWhereInput[] {
  const clauses: Prisma.IssueWhereInput[] = [];

  for (const entry of releasedates || []) {
    const parsedDate = parseFilterDate(entry?.date);
    if (!parsedDate) continue;

    const compare = readTextValue(entry?.compare) || "=";
    let variantDateClause: Prisma.VariantWhereInput;

    if (compare === "=") {
      variantDateClause = { releaseDate: { gte: startOfDay(parsedDate), lte: endOfDay(parsedDate) } };
    } else if (compare === ">=") {
      variantDateClause = { releaseDate: { gte: startOfDay(parsedDate) } };
    } else if (compare === ">") {
      variantDateClause = { releaseDate: { gt: endOfDay(parsedDate) } };
    } else if (compare === "<=") {
      variantDateClause = { releaseDate: { lte: endOfDay(parsedDate) } };
    } else { // compare === "<"
      variantDateClause = { releaseDate: { lt: startOfDay(parsedDate) } };
    }

    clauses.push({
      variants: {
        some: variantDateClause,
      },
    });
  }

  return clauses;
}

function readTextValue(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value).trim();
  return "";
}
