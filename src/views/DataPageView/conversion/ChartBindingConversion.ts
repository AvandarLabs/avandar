import { isDefined, isPlainObject, prop, propEq } from "@avandar/utils";
import { normalizeSqlForSubquery } from "@avandar/utils/sql";
import { makeProjectionDescriptorsFromSql } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromSql/makeProjectionDescriptorsFromSql";
import { reconcileQueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/reconcileQueryResultColumnBindings/reconcileQueryResultColumnBindings";
import { makeColumnSlotsFromAvaVizConfig } from "$/models/vizs/AvaVizConfig/makeColumnSlotsFromAvaVizConfig";
import { ChartFilterSql } from "./getChartFilterEffects/ChartFilterSql";
import { getChartProjections } from "./getChartFilterEffects/readChartProjections";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { ConversionChange } from "./ConversionChange.types";

type IdColumns = Extract<
  ChartGadgetSettings["columns"],
  { keyedBy: "columnId" }
>;
type Registry = IdColumns["registry"];

function _getChartReaderSqlKey(sql: string): string {
  return sql.trim().replace(/;$/, "").trimEnd();
}

function _asCandidate(name: string): QueryResult.Column {
  return { name, dataType: "varchar" };
}

function _getWildcardCandidates({
  sql,
  fields,
}: Readonly<{
  sql: string;
  fields: SourceFields | undefined;
}>): QueryResult.Column[] {
  const ast = ChartFilterSql.readChartSelect(sql);
  if (!ast || !fields || !Array.isArray(ast.columns)) {
    return [];
  }

  const selectsWildcard = ast.columns.some((item: unknown) => {
    return (
      isPlainObject(item) &&
      ChartFilterSql.getPlainChartColumnName(item.expr) === "*"
    );
  });
  // Only exported fields provide evidence that an edited wildcard still
  // returns a column.
  const names = selectsWildcard
    ? getChartProjections({ ast, fields })?.columns.filter(isDefined)
    : undefined;
  return [...new Set(names?.map(prop("name")))].map(_asCandidate);
}

function _readMatchedChartColumns({
  registry,
  sql,
  fields,
}: Readonly<{
  registry: Registry;
  sql: string;
  fields: SourceFields | undefined;
}>): {
  columns: Registry["columns"];
  complete: boolean;
} {
  const { projections, guessedNames } = _getChartProjectionEvidence({
    registry,
    sql,
    fields,
  });
  const columns = projections.map(({ queryResultColumnName }) => {
    return _asCandidate(queryResultColumnName);
  });
  const matched = reconcileQueryResultColumnBindings({
    scopeKey: registry.scopeKey,
    sqlKey: sql,
    previous: registry,
    projections,
    columns,
  }).columns.filter(({ name }) => {
    return !guessedNames.has(name.toLowerCase());
  });
  const names = new Set(
    columns.map(({ name }) => {
      return name.toLowerCase();
    }),
  );
  return {
    columns: _getRetainedColumns({ columns: matched, registry, projections }),
    complete:
      columns.length > 0 &&
      guessedNames.size === 0 &&
      names.size === columns.length,
  };
}

function _getChartProjectionEvidence({
  registry,
  sql,
  fields,
}: Readonly<{
  registry: Registry;
  sql: string;
  fields: SourceFields | undefined;
}>) {
  const normalized = normalizeSqlForSubquery(sql);
  const savedNames = new Set(registry.columns.map(prop("name")));
  const guessedNames = new Set<string>();
  const projections = makeProjectionDescriptorsFromSql({
    sql: normalized,
    columns: _getWildcardCandidates({ sql: normalized, fields }),
    resolveAggregateName: (spellings) => {
      const [first] = spellings;
      if (spellings.length === 1) {
        return first;
      }
      const saved = spellings.filter((name) => {
        return savedNames.has(name);
      });
      if (saved.length === 1) {
        return saved[0];
      }
      // Match against the whole projection, including repeated expressions.
      // None of these spellings can supply a registry name or a filter.
      spellings.forEach((name) => {
        guessedNames.add(name.toLowerCase());
      });
      return first;
    },
  });
  return { projections, guessedNames };
}

function _getRetainedColumns({
  columns,
  registry,
  projections,
}: Readonly<{
  columns: readonly QueryResult.ColumnWithId[];
  registry: Registry;
  projections: ReturnType<typeof makeProjectionDescriptorsFromSql>;
}>): Registry["columns"] {
  const generatedIds = new Set(projections.map(prop("id")));

  return columns.flatMap(({ id, name }) => {
    const matchingSaved = registry.columns.filter(propEq("id", id));
    const projection = projections.find(propEq("queryResultColumnName", name));
    const saved = matchingSaved[0];
    if (
      generatedIds.has(id) ||
      matchingSaved.length !== 1 ||
      !saved ||
      !projection
    ) {
      return [];
    }
    return [
      {
        id,
        name,
        dataType: saved.dataType,
        ...(saved.isArray === undefined ? {} : { isArray: saved.isArray }),
        expressionKey: projection.expressionKey,
        sqlExpressionKey: projection.sqlExpressionKey,
      },
    ];
  });
}

function _getChartBindingLoss({
  blockId,
  before,
  after,
}: Readonly<{
  blockId: string;
  before: IdColumns;
  after: Registry["columns"];
}>): ConversionChange[] {
  const savedIds = new Set(before.registry.columns.map(prop("id")));
  const keptIds = new Set(after.map(prop("id")));
  const losesSlot = makeColumnSlotsFromAvaVizConfig(before.vizConfig).some(
    ({ key }) => {
      return key !== undefined && savedIds.has(key) && !keptIds.has(key);
    },
  );
  return losesSlot
    ? [
        {
          blockId,
          kind: "chart_bindings_cleared",
          detail:
            "The chart lost saved bindings to its current query columns. Reconnect the affected chart settings to their columns.",
        },
      ]
    : [];
}

/** Compares and reads the column bindings of saved charts during conversion. */
export const ChartBindingConversion = {
  /**
   * Gives `convertGadgetBlock` and `getFixedQuery` the key the chart reader and
   * publisher compare to the stored registry.
   */
  getChartReaderSqlKey: _getChartReaderSqlKey,

  /**
   * Gives `convertGadgetBlock` and `getChartFilterEffects` the saved bindings
   * verified against the current query and whether they can rule out other
   * matches.
   */
  readMatchedChartColumns: _readMatchedChartColumns,

  /**
   * Reports a loss for `convertGadgetBlock` or `getFixedQuery` when a drawing
   * used a saved binding that its converted registry no longer contains.
   */
  getChartBindingLoss: _getChartBindingLoss,
};
