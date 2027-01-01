import { isDefined, isPlainObject } from "@avandar/utils";
import { normalizeSqlForSubquery } from "@avandar/utils/sql";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import { makeProjectionDescriptorsFromSql } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromSql/makeProjectionDescriptorsFromSql";
import { reconcileQueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/reconcileQueryResultColumnBindings/reconcileQueryResultColumnBindings";
import { RelationRef } from "$/models/relations/RelationRef/RelationRef";
import { isSameAsFilteringResult } from "../isSameAsFilteringResult/isSameAsFilteringResult";
import {
  findChartColumnByName,
  getChartSqlIdentifier,
  getPlainChartColumnName,
  readChartSelect,
} from "./chartFilterSql";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { DataPageFilterRecord } from "@/views/DataPagesApp/DataPageFilterStateManager/DataPageFilterStateManager";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings";
import type { Props as DataVizPBlockProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";

type DatasetField = Extract<DataPageDocument.FieldTarget, { datasetId: string }>;

/** What a filter on a legacy chart's result column would change. */
export type FilterEffect =
  | { type: "none" }
  | { type: "field"; target: DatasetField; keepsNumbers: boolean }
  | { type: "computed" };

type Projection = { name: string; target?: DatasetField };
type Projections = { columns: ReadonlyArray<Projection | undefined>; knownWidth: boolean };
type Relation = { name: string; projections: Projections | undefined };
type ColumnReference = { columnName: string } | { columnId: QueryColumn.Id };

const NONE = { type: "none" } as const;
const COMPUTED = { type: "computed" } as const;

function _getDatasetColumns(datasetId: string, fields: SourceFields): Projection[] {
  return (fields.datasets[datasetId] ?? []).map((columnName) => ({
    name: columnName, target: { datasetId, columnName },
  }));
}

function _getChartRelations(
  ast: Record<string, unknown>,
  fields: SourceFields,
  ctes: ReadonlyMap<string, Projections | undefined>,
): Relation[] {
  if (!Array.isArray(ast.from)) {
    return [];
  }
  return ast.from.flatMap((relation: unknown) => {
    if (!isPlainObject(relation)) {
      return [];
    }
    const table = getChartSqlIdentifier(relation.table)?.toLowerCase();
    const name = getChartSqlIdentifier(relation.as)?.toLowerCase() ?? table;
    if (!name) {
      return [];
    }
    if (table && relation.db == null && relation.schema == null && ctes.has(table)) {
      return [{ name, projections: ctes.get(table) }];
    }
    if (isPlainObject(relation.expr) && isPlainObject(relation.expr.ast)) {
      return [{ name, projections: _getChartProjections(relation.expr.ast, fields, ctes) }];
    }
    const ref = table && RelationRef.fromTableName(table);
    const projections = ref && ref.kind === "dataset" && fields.datasets[ref.id] !== undefined
      ? { columns: _getDatasetColumns(ref.id, fields), knownWidth: true }
      : undefined;
    return [{ name, projections }];
  });
}

function _getComputedResultName(expression: unknown): string | undefined {
  if (
    isPlainObject(expression) && expression.type === "aggr_func" &&
    expression.name === "COUNT" && !expression.over && !expression.filter &&
    isPlainObject(expression.args) && getPlainChartColumnName(expression.args.expr) === "*"
  ) {
    return "count_star()";
  }
  return undefined;
}

function _getChartProjections(
  ast: Record<string, unknown>,
  fields: SourceFields,
  outerCtes: ReadonlyMap<string, Projections | undefined> = new Map(),
): Projections | undefined {
  const ctes = new Map(outerCtes);
  if (Array.isArray(ast.with)) {
    ast.with.forEach((entry: unknown) => {
      if (!isPlainObject(entry) || !isPlainObject(entry.stmt)) {
        return;
      }
      const name = getChartSqlIdentifier(entry.name)?.toLowerCase();
      if (!name) {
        return;
      }

      if (entry.recursive) {
        // A recursive table can reference itself inside its own definition.
        ctes.set(name, undefined);
      }
      const projections = _getChartProjections(entry.stmt, fields, ctes);
      const aliases: unknown[] = Array.isArray(entry.columns) ? entry.columns : [];
      const knownWidth = projections?.knownWidth;
      const columns = projections?.columns.map((projection, index) => {
        const alias = knownWidth ? getPlainChartColumnName(aliases[index]) : undefined;
        return alias ? { ...projection, name: alias } : projection;
      });
      ctes.set(name, projections && columns ? { ...projections, columns } : projections);
    });
  }
  if (!Array.isArray(ast.columns)) {
    return undefined;
  }
  const relations = _getChartRelations(ast, fields, ctes);
  let knownWidth = true;
  const projections = ast.columns.flatMap((item: unknown) => {
    if (!isPlainObject(item)) {
      return [];
    }
    const field = getPlainChartColumnName(item.expr);
    const qualifier = isPlainObject(item.expr)
      ? getChartSqlIdentifier(item.expr.table)?.toLowerCase()
      : undefined;
    const candidates = qualifier
      ? relations.filter(({ name }) => name === qualifier)
      : relations;
    const columns = candidates.flatMap((relation) => relation.projections?.columns ?? []);
    if (field === "*") {
      knownWidth &&= candidates.length > 0 && candidates.every((relation) => relation.projections?.knownWidth);
      return columns;
    }
    const name = getChartSqlIdentifier(item.as) ?? field ?? _getComputedResultName(item.expr);
    if (name === undefined) {
      return [undefined];
    }
    const target = field && findChartColumnByName(columns.filter(isDefined), field)?.target;
    return [target ? { name, target } : { name }];
  });
  return { columns: projections, knownWidth };
}

function _getSavedColumns(props: DataVizPBlockProps) {
  if (props.columnBindingVersion !== 1 || !Array.isArray(props.columnBindings?.columns)) {
    return undefined;
  }
  return props.columnBindings.columns.filter((column) => {
    return typeof column?.id === "string" && typeof column.name === "string";
  });
}

function _getReconciledColumns(options: Readonly<{
  sql: string;
  sqlKey: string;
  names: readonly { name: string }[];
  previous: QueryResultColumnBindings.Registry;
}>): QueryResultColumnBindings.T["columns"] | undefined {
  const { sql, sqlKey, names, previous } = options;
  if (new Set(names.map(({ name }) => name.toLowerCase())).size !== names.length) {
    return undefined;
  }
  const columns = names.map(({ name }) => ({ name, dataType: "varchar" as const }));
  const projections = makeProjectionDescriptorsFromSql({ sql, columns });
  if (!projections.length || projections.length !== columns.length) {
    return undefined;
  }
  const reconciled = reconcileQueryResultColumnBindings({
    columns, previous, projections, sqlKey, scopeKey: previous.scopeKey,
  }).registry.columns;
  const generatedIds = new Set(projections.map(({ id }) => id));
  // Reconciliation can reuse a saved column object. Verify list metadata even
  // when the object still carries it.
  return reconciled.map(({ isArray: _isArray, ...column }) => {
    const prior = previous.columns.filter(({ id }) => id === column.id);
    const [saved] = prior;
    if (
      !generatedIds.has(column.id) &&
      prior.length === 1 &&
      saved?.sqlExpressionKey &&
      column.sqlExpressionKey === saved.sqlExpressionKey &&
      QueryResult.isListColumn(saved)
    ) {
      return { ...column, isArray: true };
    }
    return column;
  });
}

/**
 * Reads the result columns and source lineage of a saved chart once so
 * `convertFilters` can match its page and local filters against them.
 */
export function getChartFilterEffects({
  props,
  fields,
}: Readonly<{ props: DataVizPBlockProps; fields: SourceFields }>): {
  canFilterSourceRows: boolean;
  resultNames: { names: readonly string[]; complete: boolean };
  projectedResultNames: readonly string[] | undefined;
  isListResult: (reference: ColumnReference) => boolean;
  isResultNameUncertain: (reference: ColumnReference) => boolean;
  getPageFilterReference: (filter: DataPageFilterRecord) => ColumnReference | undefined;
  getEffect: (reference: ColumnReference) => FilterEffect;
  getResultName: (reference: ColumnReference) => string | undefined;
} {
  const sql = typeof props.nlQuery?.rawSql === "string" ? props.nlQuery.rawSql : "";
  const saved = _getSavedColumns(props);
  const sqlKey = normalizeSqlForSubquery(sql);
  const registry = props.columnBindingVersion === 1 ? props.columnBindings : undefined;
  const hasCurrentRegistry = registry?.sqlKey === sqlKey;
  const verified = hasCurrentRegistry ? saved : undefined;
  const canFilterSourceRows = GadgetSql.canFilterSourceRows(sql);
  const ast = readChartSelect(GadgetSql.splitLastStatement(sql).lastStatement);
  const projections = ast && _getChartProjections(ast, fields);
  const projectedColumns = projections?.columns.filter(isDefined) ?? [];
  const completeProjection = projections?.knownWidth && projectedColumns.length === projections.columns.length;
  const resultColumns = verified?.length ? verified : projectedColumns;
  const complete = Boolean(verified?.length || completeProjection);
  // Reconcile edited expressions the same way as the legacy reader. The
  // predicted result names are only usable when the complete projection is
  // known and supported, since an alias can outlive its original expression.
  const reconciled = !hasCurrentRegistry && registry && saved?.length && complete
    ? _getReconciledColumns({ sql, sqlKey, names: projectedColumns, previous: { ...registry, columns: saved } })
    : undefined;
  const filterableResultColumns = verified?.length
    ? verified.filter((column) => !QueryResult.isListColumn(column))
    : projectedColumns;
  const sourceColumns = GadgetSql.getSources(sql).datasetIds.flatMap((datasetId) => {
    return _getDatasetColumns(datasetId, fields);
  });

  function getResultColumn(reference: ColumnReference): Projection | QueryResult.Column | undefined {
    if ("columnId" in reference) {
      const matches = (verified ?? reconciled)?.filter(({ id }) => id === reference.columnId);
      return matches?.length === 1 ? matches[0] : undefined;
    }
    return findChartColumnByName<Projection | QueryResult.Column>(resultColumns, reference.columnName);
  }

  function getResultName(reference: ColumnReference): string | undefined {
    return getResultColumn(reference)?.name;
  }

  return {
    canFilterSourceRows,
    resultNames: { names: filterableResultColumns.map(({ name }) => name), complete },
    projectedResultNames: completeProjection ? projectedColumns.map(({ name }) => name) : undefined,
    isListResult: (reference) => {
      const column = getResultColumn(reference);
      return column !== undefined && "dataType" in column && QueryResult.isListColumn(column);
    },
    getResultName,
    isResultNameUncertain: (reference) => {
      if (!sql.trim() || getResultName(reference)) {
        return false;
      }
      if ("columnId" in reference && !hasCurrentRegistry) {
        const prior = saved?.filter(({ id }) => id === reference.columnId);
        return !reconciled || prior?.length !== 1 || !prior[0]?.sqlExpressionKey;
      }
      return !complete;
    },
    getPageFilterReference: (filter) => {
      const { filterId, columnName } = filter;
      const target = props.columnBindingVersion === 1 && Object.hasOwn(props.globalFilterTargets ?? {}, filterId)
        ? props.globalFilterTargets[filterId]
        : undefined;
      if (target?.kind === "columnId" && target.authoringColumnName === columnName) {
        return { columnId: target.columnId };
      }
      if (target?.kind === "unresolved" && target.columnName === columnName && hasCurrentRegistry) {
        return undefined;
      }
      return { columnName };
    },
    getEffect: (reference) => {
      const knownName = getResultName(reference);
      const presumedName = !ast && !complete && "columnName" in reference ? reference.columnName : undefined;
      const name = knownName ?? presumedName;
      if (name === undefined || !sql.trim()) {
        return NONE;
      }
      const projection = findChartColumnByName(projectedColumns, name);
      const target = projection
        ? projection.target
        : findChartColumnByName(sourceColumns, name)?.target;
      if (target && (!knownName || canFilterSourceRows || target.columnName === name)) {
        return {
          type: "field",
          target,
          keepsNumbers: isSameAsFilteringResult({ sql, columnName: name }),
        };
      }
      return knownName ? COMPUTED : NONE;
    },
  };
}
