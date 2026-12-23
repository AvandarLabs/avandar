import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { CategoricalLayerColumns } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getCategoricalColumnsFromLayer/getCategoricalColumnsFromLayer";

type CandidateRank = {
  tier: 0 | 1 | 2;
  count: number;
  index: number;
};

function _rankCandidate(
  options: Readonly<{
    column: QueryColumn.T;
    index: number;
    countsByColumnId: ReadonlyMap<QueryColumn.Id, number>;
  }>,
): CandidateRank {
  const { column, index, countsByColumnId } = options;
  const count = countsByColumnId.get(column.id);
  if (count !== undefined && count >= 2) {
    return { tier: 0, count, index };
  }
  if (count === 1) {
    return { tier: 1, count: 1, index };
  }
  return { tier: 2, count: Number.POSITIVE_INFINITY, index };
}

function _isBetterRank(
  options: Readonly<{ first: CandidateRank; second: CandidateRank }>,
): boolean {
  const { first, second } = options;
  if (first.tier !== second.tier) {
    return first.tier < second.tier;
  }
  if (first.count !== second.count) {
    return first.count < second.count;
  }
  return first.index < second.index;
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
      const candidateRank = _rankCandidate({
        column: candidate,
        index,
        countsByColumnId,
      });
      return _isBetterRank({ first: candidateRank, second: winner.rank })
        ? { column: candidate, rank: candidateRank }
        : winner;
    },
    {
      column: pool[0]!,
      rank: _rankCandidate({
        column: pool[0]!,
        index: 0,
        countsByColumnId,
      }),
    },
  );
  return best.column;
}
