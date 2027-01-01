import { prop, isDefined } from "@avandar/utils";
import { normalizeSqlForSubquery } from "@avandar/utils/sql";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import { readMatchedChartColumns } from "../chartBindingConversion";
import { isSameAsFilteringResult } from "../isSameAsFilteringResult/isSameAsFilteringResult";
import { findChartColumnByName, readChartSelect } from "./chartFilterSql";
import { getChartProjections, getDatasetColumns } from "./readChartProjections";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings";
import type { Projection } from "./readChartProjections";
import type { Props as DataVizPBlockProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import type { DataPageFilterRecord } from "@/views/DataPagesApp/DataPageFilterStateManager/DataPageFilterStateManager";

type DatasetField = Extract<
  DataPageDocument.FieldTarget,
  { datasetId: string }
>;

/** What a filter on a legacy chart's result column would change. */
export type FilterEffect =
  | { type: "none" }
  | { type: "field"; target: DatasetField; keepsNumbers: boolean }
  | { type: "computed" };

type ColumnReference = { columnName: string } | { columnId: QueryColumn.Id };

const NONE = { type: "none" } as const;
const COMPUTED = { type: "computed" } as const;

function _getSavedColumns(props: DataVizPBlockProps) {
  if (
    props.columnBindingVersion !== 1 ||
    !Array.isArray(props.columnBindings?.columns)
  ) {
    return undefined;
  }
  return props.columnBindings.columns.filter((column) => {
    return typeof column?.id === "string" && typeof column.name === "string";
  });
}

function _restoreVerifiedListColumns({
  saved,
  matched,
}: Readonly<{
  saved: QueryResultColumnBindings.Registry["columns"];
  matched: QueryResultColumnBindings.Registry["columns"];
}>): QueryResultColumnBindings.Registry["columns"] {
  // A reused ID verifies list metadata only if the SQL expression agrees.
  return matched.map(({ isArray: _isArray, ...column }) => {
    const prior = saved.find(({ id }) => {
      return id === column.id;
    });
    if (
      prior?.sqlExpressionKey &&
      column.sqlExpressionKey === prior.sqlExpressionKey &&
      QueryResult.isListColumn(prior)
    ) {
      return { ...column, isArray: true };
    }
    return column;
  });
}

type GetChartFilterEffectsResult = {
  canFilterSourceRows: boolean;
  resultNames: { names: readonly string[]; complete: boolean };
  isListResult: (reference: ColumnReference) => boolean;
  isResultNameUncertain: (reference: ColumnReference) => boolean;
  getPageFilterReference: (
    filter: DataPageFilterRecord,
  ) => ColumnReference | undefined;
  getEffect: (reference: ColumnReference) => FilterEffect;
  getResultName: (reference: ColumnReference) => string | undefined;
};

type FilterEffectOptions = { props: DataVizPBlockProps; fields: SourceFields };

function _getFilterableResultColumns({
  verified,
  projectedColumns,
}: Readonly<{
  verified: ReturnType<typeof _getSavedColumns>;
  projectedColumns: readonly Projection[];
}>): ReadonlyArray<Projection | QueryResult.Column> {
  return verified?.length
    ? verified.filter((column) => {
        return !QueryResult.isListColumn(column);
      })
    : projectedColumns;
}

function _readResultEvidence({ props, fields }: Readonly<FilterEffectOptions>) {
  const sql =
    typeof props.nlQuery?.rawSql === "string" ? props.nlQuery.rawSql : "";
  const saved = _getSavedColumns(props);
  const sqlKey = normalizeSqlForSubquery(sql);
  const registry =
    props.columnBindingVersion === 1 ? props.columnBindings : undefined;
  const hasCurrentRegistry = registry?.sqlKey === sqlKey;
  const verified = hasCurrentRegistry ? saved : undefined;
  const canFilterSourceRows = GadgetSql.canFilterSourceRows(sql);
  const { ast, projectedColumns, completeProjection } = _readProjectionEvidence(
    {
      sql,
      fields,
    },
  );
  const complete = Boolean(verified?.length || completeProjection);
  const { reconciled, hasCompleteMatch } = _reconcileResultColumns({
    sql,
    fields,
    registry: hasCurrentRegistry ? undefined : registry,
    saved,
  });
  return {
    sql,
    saved,
    hasCurrentRegistry,
    verified,
    canFilterSourceRows,
    ast,
    projectedColumns,
    resultColumns: verified?.length ? verified : projectedColumns,
    complete,
    hasCompleteMatch,
    reconciled,
    filterableResultColumns: _getFilterableResultColumns({
      verified,
      projectedColumns,
    }),
    sourceColumns: _getSourceColumns({ sql, fields }),
  };
}

function _reconcileResultColumns({
  sql,
  fields,
  registry,
  saved,
}: Readonly<{
  sql: string;
  fields: SourceFields;
  registry: QueryResultColumnBindings.Registry | undefined;
  saved: ReturnType<typeof _getSavedColumns>;
}>) {
  // Reconcile edited expressions using the same result evidence as the chart
  // registry. A missing match is conclusive only if every name is known.
  const matched =
    registry && saved?.length
      ? readMatchedChartColumns({
          sql,
          fields,
          registry: { ...registry, columns: saved },
        })
      : undefined;
  const reconciled =
    saved && matched
      ? _restoreVerifiedListColumns({ saved, matched: matched.columns })
      : undefined;
  return { reconciled, hasCompleteMatch: matched?.complete === true };
}

function _readProjectionEvidence({
  sql,
  fields,
}: Readonly<{ sql: string; fields: SourceFields }>) {
  const ast = readChartSelect(GadgetSql.splitLastStatement(sql).lastStatement);
  const projections = ast && getChartProjections({ ast, fields });
  const projectedColumns = projections?.columns.filter(isDefined) ?? [];
  const completeProjection =
    projections?.knownWidth &&
    projectedColumns.length === projections.columns.length;
  return { ast, projectedColumns, completeProjection };
}

function _getSourceColumns({
  sql,
  fields,
}: Readonly<{ sql: string; fields: SourceFields }>): Projection[] {
  const sourceColumns = GadgetSql.getSources(sql).datasetIds.flatMap(
    (datasetId) => {
      return getDatasetColumns({ datasetId, fields });
    },
  );

  return sourceColumns;
}

type ResultEvidence = ReturnType<typeof _readResultEvidence>;

function _makeResultReaders({
  verified,
  reconciled,
  resultColumns,
}: Readonly<ResultEvidence>) {
  function getResultColumn(
    reference: ColumnReference,
  ): Projection | QueryResult.Column | undefined {
    if ("columnId" in reference) {
      const matches = (verified ?? reconciled)?.filter(({ id }) => {
        return id === reference.columnId;
      });
      return matches?.length === 1 ? matches[0] : undefined;
    }
    return findChartColumnByName<Projection | QueryResult.Column>(
      resultColumns,
      reference.columnName,
    );
  }

  function getResultName(reference: ColumnReference): string | undefined {
    return getResultColumn(reference)?.name;
  }

  return { getResultColumn, getResultName };
}

type EffectReaderOptions = {
  reference: ColumnReference;
  evidence: ResultEvidence;
  getResultName: (reference: ColumnReference) => string | undefined;
};

function _isResultNameUncertain({
  reference,
  evidence,
  getResultName,
}: Readonly<EffectReaderOptions>): boolean {
  const { sql, hasCurrentRegistry, saved, hasCompleteMatch, complete } =
    evidence;
  if (!sql.trim() || getResultName(reference)) {
    return false;
  }
  if ("columnId" in reference && !hasCurrentRegistry) {
    const prior = saved?.filter(({ id }) => {
      return id === reference.columnId;
    });
    return (
      !hasCompleteMatch || prior?.length !== 1 || !prior[0]?.sqlExpressionKey
    );
  }
  return !complete;
}

function _getPageFilterReference({
  filter,
  props,
  hasCurrentRegistry,
}: Readonly<{
  filter: DataPageFilterRecord;
  props: DataVizPBlockProps;
  hasCurrentRegistry: boolean;
}>): ColumnReference | undefined {
  const { filterId, columnName } = filter;
  const target =
    props.columnBindingVersion === 1 &&
    Object.hasOwn(props.globalFilterTargets ?? {}, filterId)
      ? props.globalFilterTargets[filterId]
      : undefined;
  if (
    target?.kind === "columnId" &&
    target.authoringColumnName === columnName
  ) {
    return { columnId: target.columnId };
  }
  if (
    target?.kind === "unresolved" &&
    target.columnName === columnName &&
    hasCurrentRegistry
  ) {
    return undefined;
  }
  return { columnName };
}

function _getEffect({
  reference,
  evidence,
  getResultName,
}: Readonly<EffectReaderOptions>): FilterEffect {
  const {
    ast,
    complete,
    sql,
    projectedColumns,
    sourceColumns,
    canFilterSourceRows,
  } = evidence;
  const knownName = getResultName(reference);
  const presumedName =
    !ast && !complete && "columnName" in reference
      ? reference.columnName
      : undefined;
  const name = knownName ?? presumedName;
  if (name === undefined || !sql.trim()) {
    return NONE;
  }
  const projection = findChartColumnByName(projectedColumns, name);
  const target = projection
    ? projection.target
    : findChartColumnByName(sourceColumns, name)?.target;
  if (
    target &&
    (!knownName || canFilterSourceRows || target.columnName === name)
  ) {
    return {
      type: "field",
      target,
      keepsNumbers: isSameAsFilteringResult({ sql, columnName: name }),
    };
  }
  return knownName ? COMPUTED : NONE;
}

function _isListResult(
  column: Projection | QueryResult.Column | undefined,
): boolean {
  return (
    column !== undefined &&
    "dataType" in column &&
    QueryResult.isListColumn(column)
  );
}

/**
 * Reads the result columns and source lineage of a saved chart once so
 * `convertFilters` can match its page and local filters against them.
 */
export function getChartFilterEffects({
  props,
  fields,
}: Readonly<FilterEffectOptions>): GetChartFilterEffectsResult {
  const evidence = _readResultEvidence({ props, fields });
  const { canFilterSourceRows, filterableResultColumns, complete } = evidence;
  const { getResultColumn, getResultName } = _makeResultReaders(evidence);
  return {
    canFilterSourceRows,
    resultNames: {
      names: filterableResultColumns.map(prop("name")),
      complete,
    },
    isListResult: (reference) => {
      return _isListResult(getResultColumn(reference));
    },
    getResultName,
    isResultNameUncertain: (reference) => {
      return _isResultNameUncertain({ reference, evidence, getResultName });
    },
    getPageFilterReference: (filter) => {
      return _getPageFilterReference({
        filter,
        props,
        hasCurrentRegistry: evidence.hasCurrentRegistry,
      });
    },
    getEffect: (reference) => {
      return _getEffect({ reference, evidence, getResultName });
    },
  };
}
