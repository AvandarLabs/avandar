import { isPlainObject } from "@avandar/utils";
import { normalizeSqlForSubquery } from "@avandar/utils/sql";
import { DataPageJson } from "$/models/DataPage/DataPageDocument/DataPageJson";
import { ChartGadgetDescriptor } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { applyDataPageFiltersToSql } from "@/views/DataPagesApp/DataPageFilterStateManager/applyDataPageFiltersToSql/applyDataPageFiltersToSql";
import { describeLegacyFilter } from "./legacyFilterValues";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Json } from "$/types/database.types";
import type { ConversionChange } from "../ConversionChange.types";
import type { ChartChange } from "./filterConversionTypes";
import type { LegacyFilter } from "./legacyFilterValues";

function _fixChartSql({
  originalSql,
  fixed,
}: Readonly<{
  originalSql: string;
  fixed: readonly LegacyFilter[];
}>): string {
  const { earlierStatements, lastStatement } =
    GadgetSql.splitLastStatement(originalSql);
  const filtered = applyDataPageFiltersToSql({
    sql: lastStatement,
    filters: fixed.map(({ record }) => {
      return record;
    }),
  });
  const rewritten = earlierStatements
    ? `${earlierStatements} ${filtered}`
    : filtered;
  const needsResultFiltering =
    !GadgetSql.canFilterSourceRows(originalSql) &&
    GadgetSql.canFilterSourceRows(rewritten);
  // A parenthesized WITH keeps subsequent filters on the result, including
  // when the wrapper conceals a dataset-named WITH in the original query.
  return needsResultFiltering
    ? `(WITH _ava_fixed_result AS (${rewritten}) SELECT * FROM _ava_fixed_result)`
    : rewritten;
}

function _matchesProjection({
  registry,
  originalSql,
  projectedNames,
}: Readonly<{
  registry: Record<string, unknown>;
  originalSql: string;
  projectedNames: readonly string[] | undefined;
}>): boolean {
  const saved = registry.columns;
  return (
    registry.sqlKey === normalizeSqlForSubquery(originalSql) &&
    Boolean(projectedNames?.length) &&
    projectedNames !== undefined &&
    new Set(
      projectedNames.map((name) => {
        return name.toLowerCase();
      }),
    ).size === projectedNames.length &&
    Array.isArray(saved) &&
    saved.length === projectedNames.length &&
    saved.every((column, index) => {
      return (
        isPlainObject(column) &&
        column.name === projectedNames[index] &&
        typeof column.id === "string" &&
        column.id.length > 0
      );
    }) &&
    new Set(
      saved.map(({ id }) => {
        return id;
      }),
    ).size === saved.length
  );
}

type RegistryUpdateOptions = {
  settings: Record<string, unknown>;
  block: DataPageDocument.GadgetBlock;
  originalSql: string;
  sql: string;
  projectedNames: readonly string[] | undefined;
  changes: ConversionChange[];
};

function _updateRegistry({
  settings,
  block,
  originalSql,
  sql,
  projectedNames,
  changes,
}: Readonly<RegistryUpdateOptions>): void {
  const { columns } = settings;
  if (
    isPlainObject(columns) &&
    columns.keyedBy === "columnId" &&
    isPlainObject(columns.registry)
  ) {
    const { registry } = columns;
    const saved = registry.columns;
    // An outer SELECT * preserves uniquely named result columns. Check the
    // original projection independently of the saved registry before moving
    // its SQL key, since wrapping a duplicate result name can rename it.
    if (
      _matchesProjection({ registry, originalSql, projectedNames }) &&
      ChartGadgetDescriptor.open(block.settings)
    ) {
      settings.columns = {
        ...columns,
        registry: { ...registry, sqlKey: normalizeSqlForSubquery(sql) },
      };
    } else {
      settings.columns = {
        ...columns,
        registry: { ...registry, sqlKey: "", columns: [] },
      };
      if (Array.isArray(saved) && saved.length > 0) {
        changes.push({
          blockId: block.id,
          kind: "chart_bindings_cleared",
          detail:
            "Saved chart column bindings were cleared because they could not be verified against the current query. Chart settings may need to be reconnected to columns.",
        });
      }
    }
  }
}

/** Fixes computed legacy filters into the saved chart query. */
export function getFixedQuery({
  block,
  fixed,
  projectedNames,
  changes,
}: Readonly<{
  block: DataPageDocument.GadgetBlock;
  fixed: readonly LegacyFilter[];
  projectedNames: readonly string[] | undefined;
  changes: ConversionChange[];
}>): ChartChange {
  const rawSettings: unknown = block.settings;
  if (!fixed.length || !isPlainObject(rawSettings)) {
    return {};
  }
  const { query } = rawSettings;
  if (!isPlainObject(query) || typeof query.sql !== "string") {
    return {};
  }
  const sql = _fixChartSql({ originalSql: query.sql, fixed });
  const settings: Record<string, unknown> = {
    ...rawSettings,
    query: { ...query, sql },
  };
  _updateRegistry({
    settings,
    block,
    originalSql: query.sql,
    sql,
    projectedNames,
    changes,
  });
  const values = fixed.map(describeLegacyFilter).join(", ");
  const name = block.name ? `${block.name} (${values})` : values;
  return DataPageJson.isJsonValue(settings)
    ? { settings: settings as Json, name, hideName: undefined }
    : {};
}

/** Provides the block metadata needed to resolve its filter scope. */
export function getScopeBlock({
  block,
  names,
}: Readonly<{
  block: DataPageDocument.GadgetBlock;
  names: readonly string[] | undefined;
}>): DataPageDocument.GadgetBlock {
  const rawSettings: unknown = block.settings;
  if (!names || !isPlainObject(rawSettings)) {
    return block;
  }
  // Stand in for the unfiltered result metadata the reader loads for this
  // query. The copy is used only to ask BlockFilterScope about these fields.
  const settings = {
    ...rawSettings,
    columns: {
      keyedBy: "columnId",
      vizConfig: { vizType: "table" },
      registry: {
        version: 1,
        scopeKey: block.id,
        sqlKey: "",
        columns: names.map((name, index) => {
          return {
            id: `result-${index}`,
            name,
            dataType: "varchar",
          };
        }),
      },
    },
  };
  return DataPageJson.isJsonValue(settings)
    ? { ...block, settings: settings as Json }
    : block;
}

/** Reads the SQL from converted chart settings. */
export function getBlockSql(block: DataPageDocument.GadgetBlock): string {
  const query = isPlainObject(block.settings)
    ? block.settings.query
    : undefined;
  return isPlainObject(query) && typeof query.sql === "string" ? query.sql : "";
}
