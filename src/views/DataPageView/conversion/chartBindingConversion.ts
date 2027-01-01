import { isDefined, isPlainObject, prop, propEq } from "@avandar/utils";
import { normalizeSqlForSubquery } from "@avandar/utils/sql";
import { makeProjectionDescriptorsFromSql } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromSql/makeProjectionDescriptorsFromSql";
import { reconcileQueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/reconcileQueryResultColumnBindings/reconcileQueryResultColumnBindings";
import { makeColumnSlotsFromAvaVizConfig } from "$/models/vizs/AvaVizConfig/makeColumnSlotsFromAvaVizConfig";
import {
  getPlainChartColumnName,
  readChartSelect,
} from "./getChartFilterEffects/chartFilterSql";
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

/**
 * Gives `convertGadgetBlock` and `getFixedQuery` the key the chart reader and
 * publisher compare to the stored registry.
 */
export function getChartReaderSqlKey(sql: string): string {
  return sql.trim().replace(/;$/, "").trimEnd();
}

function _asCandidate(name: string): QueryResult.Column {
  return { name, dataType: "varchar" };
}

function _getProjectionCandidates({
  sql,
  fields,
  registry,
}: Readonly<{
  sql: string;
  fields: SourceFields | undefined;
  registry: Registry;
}>): QueryResult.Column[] {
  const ast = readChartSelect(sql);
  if (!ast || !Array.isArray(ast.columns)) {
    return [];
  }

  const selectsWildcard = ast.columns.some((item: unknown) => {
    return isPlainObject(item) && getPlainChartColumnName(item.expr) === "*";
  });
  // Saved names can resolve an unaliased aggregate, but only exported fields
  // provide evidence that an edited wildcard still returns a column.
  const names = selectsWildcard
    ? fields && getChartProjections({ ast, fields })?.columns.filter(isDefined)
    : registry.columns;
  return [...new Set(names?.map(prop("name")))].map(_asCandidate);
}

/**
 * Lets `convertGadgetBlock` retain only saved IDs that the current projection
 * proves. Each returned column is written from current expression evidence
 * and the matching saved column's type.
 */
export function readMatchedChartColumns({
  registry,
  sql,
  fields,
}: Readonly<{
  registry: Registry;
  sql: string;
  fields: SourceFields | undefined;
}>): Registry["columns"] {
  const normalized = normalizeSqlForSubquery(sql);
  const candidates = _getProjectionCandidates({
    sql: normalized,
    registry,
    fields,
  });
  const projections = makeProjectionDescriptorsFromSql({
    sql: normalized,
    columns: candidates,
  });
  const { columns } = reconcileQueryResultColumnBindings({
    scopeKey: registry.scopeKey,
    sqlKey: sql,
    previous: registry,
    projections,
    columns: projections.map(({ queryResultColumnName }) => {
      return _asCandidate(queryResultColumnName);
    }),
  });
  return _getRetainedColumns({ columns, registry, projections });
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

/**
 * Reports a loss for `convertGadgetBlock` or `getFixedQuery` when a drawing
 * used a saved binding that its converted registry no longer contains.
 */
export function getChartBindingLoss({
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
