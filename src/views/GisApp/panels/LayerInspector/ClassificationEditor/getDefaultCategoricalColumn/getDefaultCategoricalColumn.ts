import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { CategoricalLayerColumns } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getCategoricalLayerColumns/getCategoricalLayerColumns";

type CandidateRank = {
  tier: 0 | 1 | 2;
  count: number;
  index: number;
};

function _rankCandidate(
  column: QueryColumn.T,
  index: number,
  countsByColumnId: ReadonlyMap<QueryColumn.Id, number>,
): CandidateRank {
  const count = countsByColumnId.get(column.id);
  if (count !== undefined && count >= 2) {
    return { tier: 0, count, index };
  }
  if (count === 1) {
    return { tier: 1, count: 1, index };
  }
  return { tier: 2, count: Number.POSITIVE_INFINITY, index };
}

function _isBetterRank(a: CandidateRank, b: CandidateRank): boolean {
  if (a.tier !== b.tier) {
    return a.tier < b.tier;
  }
  if (a.count !== b.count) {
    return a.count < b.count;
  }
  return a.index < b.index;
}

/**
 * Picks the default column when switching a layer to categorical color:
 * prefers the lowest-cardinality text column with at least 2 distinct values,
 * falling back to 1-value text, first text, or lowest-cardinality non-text
 * column when no text column exists.
 *
 * Used by `ClassificationColorModeSelect` and `ClassificationEditor`.
 */
export function getDefaultCategoricalColumn(
  options: Readonly<{
    columns: Pick<CategoricalLayerColumns, "textColumns" | "otherColumns">;
    countsByColumnId?: ReadonlyMap<QueryColumn.Id, number>;
  }>,
): QueryColumn.T | undefined {
  const { columns, countsByColumnId } = options;
  const pool =
    columns.textColumns.length > 0 ? columns.textColumns : columns.otherColumns;
  if (pool.length === 0) {
    return undefined;
  }
  if (!countsByColumnId || countsByColumnId.size === 0) {
    return pool[0];
  }
  const best = pool.reduce(
    (winner, candidate, index) => {
      const candidateRank = _rankCandidate(candidate, index, countsByColumnId);
      return _isBetterRank(candidateRank, winner.rank)
        ? { column: candidate, rank: candidateRank }
        : winner;
    },
    {
      column: pool[0]!,
      rank: _rankCandidate(pool[0]!, 0, countsByColumnId),
    },
  );
  return best.column;
}
