import { isPlainObject } from "@avandar/utils";
import { normalizeSqlForSubquery } from "@avandar/utils/sql";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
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
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { Props as DataVizPBlockProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";

type DatasetField = Extract<DataPageDocument.FieldTarget, { datasetId: string }>;

/** What a filter on a legacy chart's result column would change. */
export type FilterEffect =
  | { type: "none" }
  | { type: "field"; target: DatasetField; keepsNumbers: boolean }
  | { type: "computed" };

type Projection = { name: string; target?: DatasetField };
type Relation = { name: string; columns: readonly Projection[] | undefined };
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
  ctes: ReadonlyMap<string, readonly Projection[] | undefined>,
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
    if (table && ctes.has(table)) {
      return [{ name, columns: ctes.get(table) }];
    }
    if (isPlainObject(relation.expr) && isPlainObject(relation.expr.ast)) {
      return [{ name, columns: _getChartProjections(relation.expr.ast, fields, ctes) }];
    }
    const ref = table && RelationRef.fromTableName(table);
    const columns = ref && ref.kind === "dataset" ? _getDatasetColumns(ref.id, fields) : undefined;
    return [{ name, columns }];
  });
}

function _getChartProjections(
  ast: Record<string, unknown>,
  fields: SourceFields,
  outerCtes: ReadonlyMap<string, readonly Projection[] | undefined> = new Map(),
): Projection[] | undefined {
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

      // A recursive table may refer to itself before all its columns are known.
      ctes.set(name, undefined);
      const projections = _getChartProjections(entry.stmt, fields, ctes);
      const aliases: unknown[] = Array.isArray(entry.columns) ? entry.columns : [];
      ctes.set(name, projections?.map((projection, index) => ({
        ...projection,
        name: getPlainChartColumnName(aliases[index]) ?? projection.name,
      })));
    });
  }
  if (!Array.isArray(ast.columns)) {
    return undefined;
  }
  const relations = _getChartRelations(ast, fields, ctes);
  let hasUnknownWildcard = false;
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
    const columns = candidates.flatMap((relation) => relation.columns ?? []);
    if (field === "*") {
      hasUnknownWildcard ||= candidates.some((relation) => relation.columns === undefined);
      return columns;
    }
    const name = getChartSqlIdentifier(item.as) ?? field;
    if (name === undefined) {
      return [];
    }
    const target = field && findChartColumnByName(columns, field)?.target;
    return [target ? { name, target } : { name }];
  });
  return hasUnknownWildcard ? undefined : projections;
}

function _getSavedColumns(props: DataVizPBlockProps) {
  if (props.columnBindingVersion !== 1 || !Array.isArray(props.columnBindings?.columns)) {
    return undefined;
  }
  return props.columnBindings.columns.filter((column) => {
    return typeof column?.id === "string" && typeof column.name === "string";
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
  defersToResult: boolean;
  getEffect: (reference: ColumnReference) => FilterEffect;
  getResultName: (reference: ColumnReference) => string | undefined;
} {
  const sql = typeof props.nlQuery?.rawSql === "string" ? props.nlQuery.rawSql : "";
  const saved = _getSavedColumns(props);
  const verified = props.columnBindingVersion === 1 && props.columnBindings?.sqlKey === normalizeSqlForSubquery(sql)
    ? saved
    : undefined;
  const canFilterSourceRows = GadgetSql.canFilterSourceRows(sql);
  const ast = readChartSelect(GadgetSql.splitLastStatement(sql).lastStatement);
  const projections = ast && _getChartProjections(ast, fields);
  const resultColumns: readonly { name: string }[] | undefined =
    verified?.length ? verified : projections;
  const sourceColumns = GadgetSql.getSources(sql).datasetIds.flatMap((datasetId) => {
    return _getDatasetColumns(datasetId, fields);
  });

  function getResultName(reference: ColumnReference): string | undefined {
    if ("columnId" in reference) {
      const matches = saved?.filter(({ id }) => id === reference.columnId);
      const name = matches?.length === 1 ? matches[0]?.name : undefined;
      return name && (resultColumns ? findChartColumnByName(resultColumns, name)?.name : name);
    }
    return resultColumns
      ? findChartColumnByName(resultColumns, reference.columnName)?.name
      : reference.columnName;
  }

  return {
    defersToResult: !canFilterSourceRows && !verified?.length,
    getResultName,
    getEffect: (reference) => {
      const name = getResultName(reference);
      if (name === undefined || !sql.trim()) {
        return NONE;
      }
      const projection = projections && findChartColumnByName(projections, name);
      const target = projection
        ? projection.target
        : findChartColumnByName(sourceColumns, name)?.target;
      if (target && (!resultColumns || canFilterSourceRows || target.columnName === name)) {
        return {
          type: "field",
          target,
          keepsNumbers: isSameAsFilteringResult({ sql, columnName: name }),
        };
      }
      return resultColumns ? COMPUTED : NONE;
    },
  };
}
