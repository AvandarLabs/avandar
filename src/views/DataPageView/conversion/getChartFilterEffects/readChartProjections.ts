import { isDefined, isPlainObject } from "@avandar/utils";
import { RelationRef } from "$/models/relations/RelationRef/RelationRef";
import {
  findChartColumnByName,
  getChartSqlIdentifier,
  getPlainChartColumnName,
} from "./chartFilterSql";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";

type DatasetField = Extract<
  DataPageDocument.FieldTarget,
  { datasetId: string }
>;

/** A result column and the dataset field it directly references. */
export type Projection = { name: string; target?: DatasetField };
/** Readable result columns and whether their total count is known. */
export type Projections = {
  columns: ReadonlyArray<Projection | undefined>;
  knownWidth: boolean;
};
type Relation = { name: string; projections: Projections | undefined };
/** Projects the known field names from a dataset. */
export function getDatasetColumns({
  datasetId,
  fields,
}: Readonly<{ datasetId: string; fields: SourceFields }>): Projection[] {
  return (fields.datasets[datasetId] ?? []).map((columnName) => {
    return {
      name: columnName,
      target: { datasetId, columnName },
    };
  });
}

function _getChartRelations({
  ast,
  fields,
  ctes,
}: Readonly<{
  ast: Record<string, unknown>;
  fields: SourceFields;
  ctes: ReadonlyMap<string, Projections | undefined>;
}>): Relation[] {
  return Array.isArray(ast.from)
    ? ast.from.flatMap((relation: unknown) => {
        return _getRelation({ relation, fields, ctes });
      })
    : [];
}

function _getRelation(
  options: Readonly<{
    relation: unknown;
    fields: SourceFields;
    ctes: ReadonlyMap<string, Projections | undefined>;
  }>,
): Relation[] {
  const { relation, fields, ctes } = options;
  if (!isPlainObject(relation)) {
    return [];
  }
  const table = getChartSqlIdentifier(relation.table)?.toLowerCase();
  const name = getChartSqlIdentifier(relation.as)?.toLowerCase() ?? table;
  if (!name) {
    return [];
  }
  if (
    table &&
    relation.db == null &&
    relation.schema == null &&
    ctes.has(table)
  ) {
    return [{ name, projections: ctes.get(table) }];
  }
  if (isPlainObject(relation.expr) && isPlainObject(relation.expr.ast)) {
    return [
      {
        name,
        projections: getChartProjections({
          ast: relation.expr.ast,
          fields,
          outerCtes: ctes,
        }),
      },
    ];
  }
  const ref = table && RelationRef.fromTableName(table);
  const projections = _getDirectProjection({ ref, fields });
  return [{ name, projections }];
}

function _getDirectProjection({
  ref,
  fields,
}: Readonly<{
  ref: ReturnType<typeof RelationRef.fromTableName> | "" | undefined;
  fields: SourceFields;
}>): Projections | undefined {
  return ref && ref.kind === "dataset" && fields.datasets[ref.id] !== undefined
    ? {
        columns: getDatasetColumns({ datasetId: ref.id, fields }),
        knownWidth: true,
      }
    : undefined;
}

function _getComputedResultName(expression: unknown): string | undefined {
  if (
    isPlainObject(expression) &&
    expression.type === "aggr_func" &&
    expression.name === "COUNT" &&
    !expression.over &&
    !expression.filter &&
    isPlainObject(expression.args) &&
    getPlainChartColumnName(expression.args.expr) === "*"
  ) {
    return "count_star()";
  }
  return undefined;
}

/** Reads the saved query projection and traces its source fields. */
export function getChartProjections({
  ast,
  fields,
  outerCtes = new Map(),
}: Readonly<{
  ast: Record<string, unknown>;
  fields: SourceFields;
  outerCtes?: ReadonlyMap<string, Projections | undefined>;
}>): Projections | undefined {
  const ctes = _readChartCtes({ entries: ast.with, fields, outerCtes });
  if (!Array.isArray(ast.columns)) {
    return undefined;
  }
  const relations = _getChartRelations({ ast, fields, ctes });
  return _readProjection({ items: ast.columns, relations });
}

function _readProjection({
  items,
  relations,
}: Readonly<{
  items: readonly unknown[];
  relations: readonly Relation[];
}>): Projections {
  let knownWidth = true;
  const projections = items.flatMap((item: unknown) => {
    if (!isPlainObject(item)) {
      return [];
    }
    const field = getPlainChartColumnName(item.expr);
    const qualifier = isPlainObject(item.expr)
      ? getChartSqlIdentifier(item.expr.table)?.toLowerCase()
      : undefined;
    const candidates = qualifier
      ? relations.filter(({ name }) => {
          return name === qualifier;
        })
      : relations;
    const columns = candidates.flatMap((relation) => {
      return relation.projections?.columns ?? [];
    });
    if (field === "*") {
      knownWidth &&=
        candidates.length > 0 &&
        candidates.every((relation) => {
          return relation.projections?.knownWidth;
        });
      return columns;
    }
    const name =
      getChartSqlIdentifier(item.as) ??
      field ??
      _getComputedResultName(item.expr);
    if (name === undefined) {
      return [undefined];
    }
    const target =
      field && findChartColumnByName(columns.filter(isDefined), field)?.target;
    return [target ? { name, target } : { name }];
  });
  return { columns: projections, knownWidth };
}

function _readChartCtes({
  entries,
  fields,
  outerCtes,
}: Readonly<{
  entries: unknown;
  fields: SourceFields;
  outerCtes: ReadonlyMap<string, Projections | undefined>;
}>): Map<string, Projections | undefined> {
  const ctes = new Map(outerCtes);
  if (Array.isArray(entries)) {
    entries.forEach((entry: unknown) => {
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
      const projections = getChartProjections({
        ast: entry.stmt,
        fields,
        outerCtes: ctes,
      });
      const aliases: unknown[] = Array.isArray(entry.columns)
        ? entry.columns
        : [];
      const knownWidth = projections?.knownWidth;
      const columns = projections?.columns.map((projection, index) => {
        const alias = knownWidth
          ? getPlainChartColumnName(aliases[index])
          : undefined;
        return alias ? { ...projection, name: alias } : projection;
      });
      ctes.set(
        name,
        projections && columns ? { ...projections, columns } : projections,
      );
    });
  }
  return ctes;
}
