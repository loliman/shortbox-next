import "server-only";

import { cache } from "react";
import { Prisma } from "@prisma/client";
import type { Filter } from "../../types/query-data";
import {
  hasCustomIdListFilterInTree,
  isCustomIdListFilterLeaf,
  resolveCustomFilterToIssueIds,
} from "./filter-read-custom";
import {
  buildDirectIssueFilterWhere,
  type RuntimeFilter,
} from "./filter-read-direct";

export { buildDirectIssueFilterWhere };

const FORMAT_RANK_FALLBACK = 5;

const FORMAT_RANK_BY_NAME: Record<string, number> = {
  heft: 1,
  softcover: 2,
  taschenbuch: 3,
  hardcover: 4,
};

function formatRank(format: string | null | undefined): number {
  const normalized = (format || "").trim().toLocaleLowerCase("de-DE");
  return FORMAT_RANK_BY_NAME[normalized] ?? FORMAT_RANK_FALLBACK;
}

function groupKey(fkSeries: bigint | null, number: string): string {
  return `${fkSeries ?? "x"}::${number}`;
}

type GroupAwareCandidate = {
  id: bigint;
  fkSeries: bigint | null;
  number: string;
  format: string;
};

export function selectGroupRepresentatives(
  candidates: ReadonlyArray<GroupAwareCandidate>,
  ownedGroupKeys: ReadonlySet<string>
): GroupAwareCandidate[] {
  const byKey = new Map<string, GroupAwareCandidate>();
  for (const candidate of candidates) {
    const key = groupKey(candidate.fkSeries, candidate.number);
    if (ownedGroupKeys.has(key)) continue;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, candidate);
      continue;
    }
    const candidateRank = formatRank(candidate.format);
    const existingRank = formatRank(existing.format);
    if (candidateRank < existingRank) {
      byKey.set(key, candidate);
    } else if (candidateRank === existingRank && Number(candidate.id) < Number(existing.id)) {
      byKey.set(key, candidate);
    }
  }
  return [...byKey.values()];
}

type ResolvedFilterState = {
  directIssueWhere: Prisma.IssueWhereInput | null;
  filteredIssueIds: number[] | null;
  filteredIssueIdsBigInt: bigint[] | null;
  initialFilterCount: number | undefined;
};

async function resolveFilterTreeToIssueIds(filter: unknown): Promise<number[]> {
  if (!filter || typeof filter !== "object") return [];
  const filterObj = filter as Record<string, unknown>;

  if ("operator" in filterObj && Array.isArray(filterObj.operands)) {
    const operandLists = await Promise.all(
      filterObj.operands.map((op) => resolveFilterTreeToIssueIds(op))
    );
    if (operandLists.length === 0) return [];
    if (filterObj.operator === "or") {
      const union = new Set<number>();
      for (const list of operandLists) {
        for (const id of list) union.add(id);
      }
      return Array.from(union);
    }
    const [first, ...rest] = operandLists;
    const restSets = rest.map((list) => new Set(list));
    return first.filter((id) => restSets.every((s) => s.has(id)));
  }

  const runtimeFilter = filter as RuntimeFilter;
  if (isCustomIdListFilterLeaf(runtimeFilter)) {
    return resolveCustomFilterToIssueIds(runtimeFilter);
  }

  const directWhere = buildDirectIssueFilterWhere(runtimeFilter);
  if (!directWhere) return [];

  const { prisma } = await import("../prisma/client");
  const rows = await prisma.issue.findMany({
    where: directWhere,
    select: { id: true },
  });
  return rows.map((r) => Number(r.id));
}

const resolveFilterStateCached = cache(
  async (serializedFilter: string): Promise<ResolvedFilterState> => {
    const filter = JSON.parse(serializedFilter) as Filter;

    if (hasCustomIdListFilterInTree(filter)) {
      const filteredIssueIds = await resolveFilterTreeToIssueIds(filter);
      return {
        directIssueWhere: null,
        filteredIssueIds,
        filteredIssueIdsBigInt: filteredIssueIds.map(BigInt),
        initialFilterCount: filteredIssueIds.length,
      };
    }

    const directIssueWhere = buildDirectIssueFilterWhere(filter);
    if (!directIssueWhere) {
      return {
        directIssueWhere: null,
        filteredIssueIds: [],
        filteredIssueIdsBigInt: [],
        initialFilterCount: 0,
      };
    }

    const { prisma } = await import("../prisma/client");
    const initialFilterCount = await prisma.issue.count({ where: directIssueWhere });
    return {
      directIssueWhere,
      filteredIssueIds: null,
      filteredIssueIdsBigInt: null,
      initialFilterCount,
    };
  }
);

export async function resolveFilterState(
  filter: Filter | null | undefined
): Promise<ResolvedFilterState> {
  if (!filter) {
    return {
      directIssueWhere: null,
      filteredIssueIds: null,
      filteredIssueIdsBigInt: null,
      initialFilterCount: undefined,
    };
  }

  return resolveFilterStateCached(JSON.stringify(filter));
}

export async function readFilterCount(
  filter: Filter | null | undefined
): Promise<number | undefined> {
  if (!filter) return undefined;

  return (await resolveFilterState(filter)).initialFilterCount;
}
