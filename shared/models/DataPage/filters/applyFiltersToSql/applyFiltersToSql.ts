import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { makeFilterCondition } from "$/models/DataPage/filters/makeFilterCondition/makeFilterCondition.ts";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql.ts";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types.ts";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types.ts";

/** The start of a query that has shared table expressions of its own. */
const WITH_START =
  /^(?:\s|--[^\n]*\n|\/\*[\s\S]*?\*\/)*with\s+(?:recursive\s+)?/i;

type FilteredSql =
  | { status: "applied"; sql: string }
  | { status: "cannot"; filterIds: string[] };

/** A filter is lost when none of the fields it narrows can be reached. */
function _getLostFilterIds(
  options: Readonly<{
    filters: readonly AppliedFilter[];
    reached: readonly AppliedFilter[];
  }>,
): string[] {
  const reachedIds = new Set(
    options.reached.map((filter) => {
      return filter.filterId;
    }),
  );
  const lostIds = options.filters
    .map((filter) => {
      return filter.filterId;
    })
    .filter((filterId) => {
      return !reachedIds.has(filterId);
    });
  return [...new Set(lostIds)];
}

function _joinConditions(
  conditions: ReadonlyArray<{ columnName: string; filter: AppliedFilter }>,
): string {
  return conditions
    .map(({ columnName, filter }) => {
      return makeFilterCondition({ columnName, test: filter.test });
    })
    .join(" AND ");
}

function _prependFilteredSources(
  options: Readonly<{ sql: string; sources: readonly string[] }>,
): string {
  const { sql, sources } = options;
  const start = WITH_START.exec(sql)?.[0];
  return start === undefined
    ? `WITH ${sources.join(", ")} ${sql}`
    : `${start}${sources.join(", ")}, ${sql.slice(start.length)}`;
}

/**
 * Puts a filtered copy of each dataset in front of the query, under the
 * dataset's own name, so that the query reads the copy.
 */
function _filterSourceRows(
  options: Readonly<{
    sql: string;
    filters: readonly AppliedFilter[];
    fields: Readonly<SourceFields>;
  }>,
): FilteredSql {
  const { sql, filters, fields } = options;
  const datasets = GadgetSql.getSources(sql).datasetIds.map((datasetId) => {
    const conditions = filters.flatMap((filter) => {
      const { target } = filter;
      const isInDataset =
        "datasetId" in target &&
        target.datasetId === datasetId &&
        (fields.datasets[datasetId] ?? []).includes(target.columnName);
      return isInDataset ? [{ columnName: target.columnName, filter }] : [];
    });
    return { datasetId, conditions };
  });
  const filtered = datasets.filter((dataset) => {
    return dataset.conditions.length > 0;
  });
  const lostIds = _getLostFilterIds({
    filters,
    reached: filtered.flatMap((dataset) => {
      return dataset.conditions.map((condition) => {
        return condition.filter;
      });
    }),
  });
  if (lostIds.length > 0) {
    return { status: "cannot", filterIds: lostIds };
  }
  const sources = filtered.map(({ datasetId, conditions }) => {
    const table = quoteSqlIdentifier(datasetId);
    return `${table} AS (SELECT * FROM ${table} WHERE ${_joinConditions(conditions)})`;
  });
  return { status: "applied", sql: _prependFilteredSources({ sql, sources }) };
}

/** Filters the rows that the last statement returns. */
function _filterResult(
  options: Readonly<{
    sql: string;
    filters: readonly AppliedFilter[];
    resultColumns: readonly string[];
  }>,
): FilteredSql {
  const { sql, filters, resultColumns } = options;
  const conditions = filters.flatMap((filter) => {
    const { target } = filter;
    return "columnName" in target && resultColumns.includes(target.columnName)
      ? [{ columnName: target.columnName, filter }]
      : [];
  });
  const lostIds = _getLostFilterIds({
    filters,
    reached: conditions.map((condition) => {
      return condition.filter;
    }),
  });
  if (lostIds.length > 0) {
    return { status: "cannot", filterIds: lostIds };
  }
  const { earlierStatements, lastStatement } =
    GadgetSql.splitLastStatement(sql);
  const wrapped =
    `SELECT * FROM (${lastStatement}) AS "_page_result" ` +
    `WHERE ${_joinConditions(conditions)}`;
  return {
    status: "applied",
    sql: earlierStatements ? `${earlierStatements} ${wrapped}` : wrapped,
  };
}

/**
 * Narrows a query to the rows the filters keep. The source rows are filtered
 * where the query allows it, and otherwise the result, which needs the field
 * among `resultColumns`. The query's own text is never rewritten, only read to
 * decide. Returns `cannot` with the filters that neither way can follow.
 */
export function applyFiltersToSql(
  options: Readonly<{
    sql: string;
    filters: readonly AppliedFilter[];
    fields: Readonly<SourceFields>;
    resultColumns?: readonly string[];
  }>,
): FilteredSql {
  const { sql, filters, fields, resultColumns = [] } = options;
  if (filters.length === 0) {
    return { status: "applied", sql };
  }
  return GadgetSql.canFilterSourceRows(sql)
    ? _filterSourceRows({ sql, filters, fields })
    : _filterResult({ sql, filters, resultColumns });
}
