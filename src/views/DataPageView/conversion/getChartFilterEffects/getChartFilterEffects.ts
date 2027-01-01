import { prop, isDefined } from "@avandar/utils";
import { normalizeSqlForSubquery } from "@avandar/utils/sql";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import { makeProjectionDescriptorsFromSql } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromSql/makeProjectionDescriptorsFromSql";
import { reconcileQueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/reconcileQueryResultColumnBindings/reconcileQueryResultColumnBindings";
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

function _getReconciledColumns(
  options: Readonly<{
    sql: string;
    sqlKey: string;
    names: ReadonlyArray<{ name: string }>;
    previous: QueryResultColumnBindings.Registry;
  }>,
): QueryResultColumnBindings.T["columns"] | undefined {
  const { sql, sqlKey, names, previous } = options;
  if (
    new Set(
      names.map(({ name }) => {
        return name.toLowerCase();
      }),
    ).size !== names.length
  ) {
    return undefined;
  }
  const columns = names.map(({ name }) => {
    return {
      name,
      dataType: "varchar" as const,
    };
  });
  const projections = makeProjectionDescriptorsFromSql({ sql, columns });
  if (!projections.length || projections.length !== columns.length) {
    return undefined;
  }
  const reconciled = reconcileQueryResultColumnBindings({
    columns,
    previous,
    projections,
    sqlKey,
    scopeKey: previous.scopeKey,
  }).registry.columns;
  return _restoreVerifiedListColumns({ previous, projections, reconciled });
}

function _restoreVerifiedListColumns({
  previous,
  projections,
  reconciled,
}: Readonly<{
  previous: QueryResultColumnBindings.Registry;
  projections: ReturnType<typeof makeProjectionDescriptorsFromSql>;
  reconciled: ReturnType<
    typeof reconcileQueryResultColumnBindings
  >["registry"]["columns"];
}>): QueryResultColumnBindings.T["columns"] {
  const generatedIds = new Set(
    projections.map(({ id }) => {
      return id;
    }),
  );
  // Reconciliation can reuse a saved column object. Verify list metadata even
  // when the object still carries it.
  return reconciled.map(({ isArray: _isArray, ...column }) => {
    const prior = previous.columns.filter(({ id }) => {
      return id === column.id;
    });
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

type GetChartFilterEffectsResult = {
  canFilterSourceRows: boolean;
  resultNames: { names: readonly string[]; complete: boolean };
  projectedResultNames: readonly string[] | undefined;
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
  const ast = readChartSelect(GadgetSql.splitLastStatement(sql).lastStatement);
  const projections = ast && getChartProjections({ ast, fields });
  const projectedColumns = projections?.columns.filter(isDefined) ?? [];
  const completeProjection =
    projections?.knownWidth &&
    projectedColumns.length === projections.columns.length;
  const complete = Boolean(verified?.length || completeProjection);
  // Reconcile edited expressions the same way as the legacy reader. The
  // predicted result names are only usable when the complete projection is
  // known and supported, since an alias can outlive its original expression.
  const reconciled =
    !hasCurrentRegistry && registry && saved?.length && complete
      ? _getReconciledColumns({
          sql,
          sqlKey,
          names: projectedColumns,
          previous: { ...registry, columns: saved },
        })
      : undefined;
  return {
    sql,
    saved,
    hasCurrentRegistry,
    verified,
    canFilterSourceRows,
    ast,
    projectedColumns,
    completeProjection,
    resultColumns: verified?.length ? verified : projectedColumns,
    complete,
    reconciled,
    filterableResultColumns: _getFilterableResultColumns({
      verified,
      projectedColumns,
    }),
    sourceColumns: _getSourceColumns({ sql, fields }),
  };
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
  const { sql, hasCurrentRegistry, saved, reconciled, complete } = evidence;
  if (!sql.trim() || getResultName(reference)) {
    return false;
  }
  if ("columnId" in reference && !hasCurrentRegistry) {
    const prior = saved?.filter(({ id }) => {
      return id === reference.columnId;
    });
    return !reconciled || prior?.length !== 1 || !prior[0]?.sqlExpressionKey;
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
  const {
    canFilterSourceRows,
    filterableResultColumns,
    complete,
    completeProjection,
    projectedColumns,
  } = evidence;
  const { getResultColumn, getResultName } = _makeResultReaders(evidence);
  return {
    canFilterSourceRows,
    resultNames: {
      names: filterableResultColumns.map(prop("name")),
      complete,
    },
    projectedResultNames: completeProjection
      ? projectedColumns.map(prop("name"))
      : undefined,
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
