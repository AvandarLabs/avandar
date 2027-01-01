import { isPlainObject, prop } from "@avandar/utils";
import { normalizeSqlForSubquery } from "@avandar/utils/sql";
import { DataPageJson } from "$/models/DataPage/DataPageDocument/DataPageJson";
import { ChartGadgetDescriptor } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { applyDataPageFiltersToSql } from "@/views/DataPagesApp/DataPageFilterStateManager/applyDataPageFiltersToSql/applyDataPageFiltersToSql";
import { ChartBindingConversion } from "../ChartBindingConversion";
import { LegacyFilterValues } from "./LegacyFilterValues";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { Json } from "$/types/database.types";
import type { ConversionChange } from "../ConversionChange.types";
import type { ChartChange } from "./filterConversionTypes";
import type { LegacyFilter } from "./LegacyFilterValues";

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
    filters: fixed.map(prop("record")),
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

type IdColumns = Extract<
  ChartGadgetSettings["columns"],
  { keyedBy: "columnId" }
>;

function _hasUniqueSavedColumns(
  saved: IdColumns["registry"]["columns"],
): boolean {
  return (
    saved.every(({ id, name }) => {
      return Boolean(id.length && name.length);
    }) &&
    new Set(saved.map(prop("id"))).size === saved.length &&
    new Set(
      saved.map(({ name }) => {
        return name.toLowerCase();
      }),
    ).size === saved.length
  );
}

type UpdateRegistryOptions = {
  settings: Record<string, unknown>;
  block: DataPageDocument.GadgetBlock;
  originalSql: string;
  sql: string;
  changes: ConversionChange[];
};

function _updateRegistry({
  settings,
  block,
  originalSql,
  sql,
  changes,
}: Readonly<UpdateRegistryOptions>): void {
  const { columns } = settings;
  if (
    !isPlainObject(columns) ||
    columns.keyedBy !== "columnId" ||
    !ChartGadgetDescriptor.open(block.settings)
  ) {
    return;
  }
  const before = columns as IdColumns;
  const { registry } = before;
  // The legacy reader uses the same SELECT * wrapper. A current registry
  // lets those saved labels resolve after the wrap, even if some are missing
  // from the exported fields or have no name the parser can derive.
  if (
    (registry.sqlKey ===
      ChartBindingConversion.getChartReaderSqlKey(originalSql) ||
      registry.sqlKey === normalizeSqlForSubquery(originalSql)) &&
    _hasUniqueSavedColumns(registry.columns)
  ) {
    settings.columns = {
      ...before,
      registry: {
        ...registry,
        sqlKey: ChartBindingConversion.getChartReaderSqlKey(sql),
      },
    };
  } else {
    settings.columns = {
      ...before,
      registry: { ...registry, sqlKey: "", columns: [] },
    };
    changes.push(
      ...ChartBindingConversion.getChartBindingLoss({
        blockId: block.id,
        before,
        after: [],
      }),
    );
  }
}

function _getFixedQuery({
  block,
  fixed,
  changes,
}: Readonly<{
  block: DataPageDocument.GadgetBlock;
  fixed: readonly LegacyFilter[];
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
    changes,
  });
  const values = fixed.map(LegacyFilterValues.describeLegacyFilter).join(", ");
  const name = block.name ? `${block.name} (${values})` : values;
  return DataPageJson.isJsonValue(settings)
    ? { settings: settings as Json, name, hideName: undefined }
    : {};
}

function _getScopeBlock({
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
  return DataPageJson.isJsonValue(settings) ? { ...block, settings } : block;
}

function _getBlockSql(block: DataPageDocument.GadgetBlock): string {
  const query = isPlainObject(block.settings)
    ? block.settings.query
    : undefined;
  return isPlainObject(query) && typeof query.sql === "string" ? query.sql : "";
}

/** Reads and updates converted chart queries for legacy filter conversion. */
export const ChartFilterQuery = {
  /** Fixes computed legacy filters into the saved chart query. */
  getFixedQuery: _getFixedQuery,

  /** Provides the block metadata needed to resolve its filter scope. */
  getScopeBlock: _getScopeBlock,

  /** Reads the SQL from converted chart settings. */
  getBlockSql: _getBlockSql,
};
