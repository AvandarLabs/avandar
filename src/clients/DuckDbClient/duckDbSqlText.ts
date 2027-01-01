import { objectEntries } from "@avandar/utils";
import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion";
import type { DuckDbDataType } from "$/models/datasets/DatasetColumn/DuckDbDataTypes";
import type { DuckDbLoadParquetOptions } from "@/clients/DuckDbClient/duckDbClientOperations";

/** Escapes a value for use inside a single-quoted SQL string literal. */
export function escapeSqlSingleQuotedLiteral(value: string): string {
  return value.replaceAll("'", "''");
}

/**
 * Prefix of the auxiliary view that exposes a dataset's physical row order.
 *
 * Deliberately not a `RelationRef` prefix: an `ava_rows_` view is an internal
 * implementation detail of ordering, never a relation a query may name, so
 * `RelationRef.fromTableName` must not resolve it.
 */
const ROW_NUMBERED_VIEW_PREFIX = "ava_rows_";

/**
 * Names the auxiliary view that carries a dataset's `file_row_number`.
 *
 * A dataset's public view is `SELECT * FROM read_parquet(...)` without
 * `file_row_number = true`, which verifiably hides the column, and adding it
 * there would leak an internal column into every `SELECT *` in the product. So
 * ordering reads a parallel view instead. This is what gives the `first` value
 * picker a **total** order: contributing dataset, then physical row.
 */
export function getRowNumberedViewName(tableName: string): string {
  return `${ROW_NUMBERED_VIEW_PREFIX}${tableName}`;
}

/**
 * Prefix of the auxiliary view that exposes a dataset's values as stored:
 * its renames and casts, none of its conversions, and no keep-original
 * copies. Deliberately not a `RelationRef` prefix, for the same reason as
 * `ava_rows_`.
 */
const RAW_VALUES_VIEW_PREFIX = "ava_raw_";

/**
 * Names the auxiliary view of a dataset's values before any conversion.
 * Profiling, matching, and the apply flow's preview and unmatched values
 * read it, because a converted dataset's public view holds labels.
 */
export function getRawValuesViewName(tableName: string): string {
  return `${RAW_VALUES_VIEW_PREFIX}${tableName}`;
}

/**
 * The dataset table an `ava_raw_` view reads, or undefined for any other
 * name. The inverse of `getRawValuesViewName`, which the SQL analyzer uses
 * to treat the view as a read of that dataset.
 */
export function getTableNameFromRawValuesViewName(
  viewName: string,
): string | undefined {
  return viewName.startsWith(RAW_VALUES_VIEW_PREFIX)
    ? viewName.slice(RAW_VALUES_VIEW_PREFIX.length)
    : undefined;
}

/**
 * Prefix of the private lookup table that holds a dataset's found locations
 * during load. Deliberately unknown to `RelationRef.fromTableName` and the SQL
 * analyzer so user SQL can never read it directly. Only internal load
 * statements marked with `TRUSTED_INTERNAL_SQL` under the dataset lease
 * reference it.
 */
const LOCATION_LOOKUP_TABLE_PREFIX = "ava_geo_";

/**
 * Names the private location lookup table for a dataset load.
 *
 * Used by the dataset load path when creating, joining, and dropping a
 * dataset's found-location lookup table under its DuckDB lease.
 */
export function getLocationLookupTableName(tableName: string): string {
  return `${LOCATION_LOOKUP_TABLE_PREFIX}${tableName}`;
}

/**
 * Prefix of the table that stages one concept's generated individuals.
 *
 * Deliberately not a `RelationRef` prefix, for the same reason as
 * `ava_rows_`: the staging table is an intermediate of individual generation,
 * never a relation a query may name, so `RelationRef.fromTableName` must not
 * resolve it.
 */
const STAGING_INDIVIDUALS_TABLE_PREFIX = "ava_staging_individuals_";
const STAGING_INDIVIDUALS_ID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Names the table that individual generation writes its rows to before they
 * are upserted into Postgres.
 *
 * This table used to be named with the concept's **bare** id, which broke the
 * invariant `RelationRef.fromTableName` encodes: a bare UUID in a table name
 * always means a dataset. A concept's staging table was therefore
 * indistinguishable from a dataset's table, so the catalog held a name that
 * read back as a dataset reference for an id that is not a dataset. Every
 * later consumer of `fromTableName` trusts that invariant, so the prefix is
 * required rather than cosmetic.
 */
export function getStagingIndividualsTableName(conceptId: string): string {
  return `${STAGING_INDIVIDUALS_TABLE_PREFIX}${conceptId}`;
}

/**
 * Reports whether a DuckDB table name is an individual-generation staging
 * table: the prefix followed by a concept id.
 *
 * The SQL analyzer needs this for the same reason it needs
 * `getTableNameFromRowNumberedViewName`: it fails closed on any source name it
 * cannot account for, and `generateIndividuals` reads its own staging table
 * back (`DESCRIBE`, `SELECT count(*)`, and the paged `SELECT`) through
 * `runRawQuery`. Before the `ava_staging_individuals_` prefix existed the table
 * was named with the concept's bare id, which the analyzer resolved as a
 * dataset and therefore allowed; adding the prefix made every one of those
 * reads `uninspectable-source`, so the sync threw the moment the upsert began.
 *
 * Unlike an `ava_rows_` view, a staging table reads no dataset: it is a
 * materialized table the caller just created from relations it was already
 * authorized for, so it contributes no relation and needs no lease of its own.
 */
export function isStagingIndividualsTableName(tableName: string): boolean {
  return (
    tableName.startsWith(STAGING_INDIVIDUALS_TABLE_PREFIX) &&
    STAGING_INDIVIDUALS_ID_REGEX.test(
      tableName.slice(STAGING_INDIVIDUALS_TABLE_PREFIX.length),
    )
  );
}

/**
 * The dataset table an `ava_rows_` view reads, or undefined for any other name.
 *
 * The inverse of `getRowNumberedViewName`, and the SQL analyzer's reason for
 * needing it is not cosmetic: the auxiliary view reads the dataset's own
 * registered parquet file, so a statement naming it is a read of that dataset
 * and needs that dataset's lease and its authorization. Without this the
 * analyzer cannot account for the name at all and refuses the statement, which
 * silently disables every `first` value picker.
 */
export function getTableNameFromRowNumberedViewName(
  viewName: string,
): string | undefined {
  return viewName.startsWith(ROW_NUMBERED_VIEW_PREFIX)
    ? viewName.slice(ROW_NUMBERED_VIEW_PREFIX.length)
    : undefined;
}

/**
 * The alias every subquery reads its dataset rows under. It must stay
 * `dataset`: `getEntityKeyComparisonSql` qualifies the key with it.
 */
export const DATASET_ALIAS = "dataset";

/**
 * The aggregate that picks a text column's last or first value
 * alphabetically, as `arg_max` or `arg_min`.
 *
 * The comparison key ignores case and accents. It is cast to `VARCHAR` first,
 * because DuckDB maps some types (UUID, BLOB, JSON, lists) to text in Ava but
 * `strip_accents` accepts only `VARCHAR`. The key is paired with the value in
 * a struct, which compares field by field, so values that share a key
 * ("apple" and "Apple") tie-break by the value itself in byte order, in the
 * same direction. The pick never depends on scan order, and the aggregate
 * returns the original value.
 */
export function buildTextExtremeSql(
  options: Readonly<{ value: string; aggregate: "arg_max" | "arg_min" }>,
): string {
  const { value, aggregate } = options;
  const key = `lower(strip_accents(CAST(${value} AS VARCHAR)))`;
  return `${aggregate}(${value}, {'k': ${key}, 'v': ${value}})`;
}

/**
 * Matches an outer table's entity key to a contributing dataset's key column,
 * comparing both as text.
 *
 * The cast is required rather than defensive. The keys arriving on the two
 * sides are not guaranteed to share a DuckDB type: a concept's spine carries
 * `individuals.external_id`, which is `text` in Postgres, while the dataset's
 * key column carries whatever its parquet file says, commonly `BIGINT`. DuckDB
 * resolves `VARCHAR = BIGINT` by casting the VARCHAR side to the number, which
 * raises a conversion error the moment one id is not numeric, so the whole
 * query fails on data that is perfectly valid. Casting both sides to VARCHAR
 * instead compares them the way Postgres stores them.
 *
 * It is also a fix, not only an enabler, for `generateIndividuals`: its
 * `external_ids` CTE is a `UNION ALL` across several datasets' key columns, so
 * that column is already VARCHAR whenever those datasets disagree, and it was
 * already being compared against a possibly numeric key column.
 *
 * Equal values always produce equal casts, so no caller loses a match it had
 * before.
 */
export function getEntityKeyComparisonSql(
  options: Readonly<{
    /** The alias the outer table carrying the entity keys is joined under. */
    externalIdsTable: string;
    externalIdColumn: string;
    /** The contributing dataset's key column, under the `dataset` alias. */
    primaryKeyColumnName: string;
  }>,
): string {
  // Quoted rather than wrapped in bare double quotes, so a key column whose
  // name contains `"` still compiles.
  const outerKey = `${quoteSqlIdentifier(options.externalIdsTable)}.${quoteSqlIdentifier(options.externalIdColumn)}`;
  const datasetKey = `${DATASET_ALIAS}.${quoteSqlIdentifier(options.primaryKeyColumnName)}`;
  return `CAST(${outerKey} AS VARCHAR) = CAST(${datasetKey} AS VARCHAR)`;
}

/** One stored column's replacement, as a loader receives it. */
type ParquetColumnReplacement = NonNullable<
  DuckDbLoadParquetOptions["columnReplacements"]
>[string];

/** Options for {@link getParquetProjectionClauses}. */
type ParquetProjectionOptions = Readonly<{
  /** Kept values to append to each ordered column's ENUM, by original name. */
  keptValuesByColumn?: Readonly<Record<string, readonly string[]>>;
  /** Leaves conversions out, for the raw-values view. */
  omitsValueMappings?: boolean;
}>;

/**
 * A stored column's value: the column itself, or `TRY_CAST` to `dataType`.
 * For a converted column, `dataType` is the type it had before converting,
 * so the conversion and the raw-values view read the value users saw
 * before; its keep-original copy is cast to its own stored type.
 */
function _getStoredValueSql({
  columnName,
  dataType,
}: {
  columnName: string;
  dataType: DuckDbDataType | undefined;
}): string {
  const columnSql = quoteSqlIdentifier(columnName);
  return dataType ? `TRY_CAST(${columnSql} AS ${dataType})` : columnSql;
}

/** The select-list items that replace one stored column. */
function _getReplacementItems({
  columnName,
  replacement,
  options,
}: {
  columnName: string;
  replacement: ParquetColumnReplacement;
  options: ParquetProjectionOptions;
}): string[] {
  const outputNameSql = quoteSqlIdentifier(replacement.alias ?? columnName);
  const storedValueSql = _getStoredValueSql({
    columnName,
    dataType: replacement.dataType,
  });
  const { valueMapping } = replacement;
  if (valueMapping === undefined || options.omitsValueMappings) {
    return [`${storedValueSql} AS ${outputNameSql}`];
  }
  const convertedSql = ColumnConversion.toCaseSql({
    valueSql: storedValueSql,
    conversion: valueMapping,
    keptValues: options.keptValuesByColumn?.[columnName],
  });
  const convertedItem = `${convertedSql} AS ${outputNameSql}`;
  if (valueMapping.keepsOriginalAs === undefined) {
    return [convertedItem];
  }
  const copySql = _getStoredValueSql({
    columnName,
    dataType: replacement.originalCopyDataType,
  });
  return [
    convertedItem,
    `${copySql} AS ${quoteSqlIdentifier(valueMapping.keepsOriginalAs)}`,
  ];
}

/**
 * Builds the `EXCLUDE`/replacement clauses for a parquet projection. A
 * renamed or retyped column is excluded and selected again under its name
 * and type. A converted column is selected as its conversion, followed by
 * its `<column>_original` copy when it keeps one, cast to
 * `originalCopyDataType` when that is set. With
 * `omitsValueMappings`, conversions and copies are left out, for the view
 * of a dataset's values as stored.
 */
export function getParquetProjectionClauses(
  columnReplacements: DuckDbLoadParquetOptions["columnReplacements"],
  options: ParquetProjectionOptions = {},
): { excludeClause: string; replaceClause: string } {
  const entries = objectEntries(columnReplacements ?? {});
  const exclusions = entries.map(([columnName]) => {
    return quoteSqlIdentifier(columnName);
  });
  const items = entries.flatMap(([columnName, replacement]) => {
    return _getReplacementItems({ columnName, replacement, options });
  });
  return {
    excludeClause:
      exclusions.length > 0 ? `EXCLUDE (${exclusions.join(", ")})` : "",
    replaceClause: items.length > 0 ? `, ${items.join(", ")}` : "",
  };
}

/**
 * One query per column whose conversion outputs an `ENUM`, reading the
 * values it keeps beside its labels from `relationSql`. A loader runs them
 * before it builds the view and passes their rows to
 * `getParquetProjectionClauses` as `keptValuesByColumn`, so the cast to the
 * `ENUM` never meets a value it lacks.
 */
export function getKeptEnumValuesQueries(
  options: Readonly<{
    columnReplacements: DuckDbLoadParquetOptions["columnReplacements"];
    relationSql: string;
  }>,
): Array<{ columnName: string; sql: string }> {
  return objectEntries(options.columnReplacements ?? {}).flatMap(
    ([columnName, replacement]) => {
      const conversion = replacement.valueMapping;
      if (
        conversion === undefined ||
        ColumnConversion.getOutputType(conversion).kind !== "enum"
      ) {
        return [];
      }
      const sql = ColumnConversion.toKeptValuesSql({
        relationSql: options.relationSql,
        valueSql: _getStoredValueSql({
          columnName,
          dataType: replacement.dataType,
        }),
        conversion,
      });
      return [{ columnName, sql }];
    },
  );
}

/** A `$name$` placeholder: a name of letters, digits, and underscores. */
const QUERY_PARAM_PLACEHOLDER_REGEX = /\$([A-Za-z_][A-Za-z0-9_]*)\$/g;

/**
 * Substitutes `$name$` placeholders in a query with their parameters, in
 * one pass. A parameter's value is inserted as written: `$&`, `` $` ``,
 * `$'`, and `$$` in it stay literal, and a placeholder inside it is never
 * substituted in turn, so a code-list label in a view's projection can
 * never rewrite the statement around it. A placeholder with no parameter,
 * or an undefined one, is left as it is.
 */
export function getQueryStringFromParams(
  options: Readonly<{
    params: Record<string, string | number | bigint | undefined>;
    queryString: string;
  }>,
): string {
  return options.queryString.replace(
    QUERY_PARAM_PLACEHOLDER_REGEX,
    (placeholder: string, parameterName: string) => {
      const argumentValue = Object.hasOwn(options.params, parameterName)
        ? options.params[parameterName]
        : undefined;
      return argumentValue === undefined ? placeholder : String(argumentValue);
    },
  );
}

/** Flattens dataset ID groups into one list without duplicates. */
export function mergeDuckDbDatasetIds(
  ...datasetIdGroups: readonly string[][]
): string[] {
  return Array.from(new Set(datasetIdGroups.flat()));
}
