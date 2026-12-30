import { makeBucketMap } from "@avandar/utils";
import { quoteSqlIdentifier, quoteSqlLiteral } from "@avandar/utils/sql";
import { MAX_COLUMN_LABELS } from "@/lib/agent/dataAgent/columnDetails/ColumnDetails";
import { detectColumnFormat } from "@/lib/agent/dataAgent/columnDetails/detectColumnFormat/detectColumnFormat";
import { ColumnProfileSql } from "@/lib/dataDictionaries/ColumnProfileSql/ColumnProfileSql";
import type {
  ColumnDetail,
  ColumnDetails,
} from "@/lib/agent/dataAgent/columnDetails/ColumnDetails";

/** A column to read: its name and its app data type. */
export type DetailedColumn = Readonly<{ name: string; dataType: string }>;

/** One result row, keyed by column name. */
export type ColumnDetailsRow = Readonly<Record<string, unknown>>;

/** The numbers Excel stores for dates from 1954 to 2119. */
const EXCEL_SERIAL_RANGE = { min: 20_000, max: 80_000 };

/** A year below this means a format read a two-digit year as a full one. */
const MIN_DATE_YEAR = 1000;

/**
 * How far past `MAX_COLUMN_LABELS` an approximate distinct count may be for
 * the exact list still to be worth reading.
 */
const APPROXIMATE_COUNT_MARGIN = 10;

const NUMBER_TYPES: ReadonlySet<string> = new Set(["bigint", "double"]);

function _isText(column: DetailedColumn): boolean {
  return column.dataType === "varchar";
}

/** Only text and number columns can hold values in a format to detect. */
function _canHaveFormat(column: DetailedColumn): boolean {
  return _isText(column) || NUMBER_TYPES.has(column.dataType);
}

/** The condition that a cell has a value. Blank text has none. */
function _buildIsFilledSql(column: DetailedColumn): string {
  const name = quoteSqlIdentifier(column.name);
  return _isText(column) ? `trim(${name}) <> ''` : `${name} IS NOT NULL`;
}

/** The exact counts of one column, read from every row. */
function _buildCountParts(column: DetailedColumn, index: number): string[] {
  const isFilled = _buildIsFilledSql(column);
  return [
    `count(*) FILTER (WHERE ${isFilled}) AS "filled_${index}"`,
    `approx_count_distinct(${quoteSqlIdentifier(column.name)}) FILTER (WHERE ${isFilled}) AS "distinct_${index}"`,
  ];
}

/** The format counts of one column, read from the sample. */
function _buildSampleParts(column: DetailedColumn, index: number): string[] {
  if (!_canHaveFormat(column)) {
    return [];
  }
  const name = quoteSqlIdentifier(column.name);
  const number = `TRY_CAST(${name} AS DOUBLE)`;
  const dateParts = _isText(column)
    ? ColumnProfileSql.DATE_FORMATS.map((format, formatIndex) => {
        const date = `try_strptime(${name}, ${quoteSqlLiteral(format)})`;
        return `count(*) FILTER (WHERE year(${date}) >= ${MIN_DATE_YEAR}) AS "date_${index}_${formatIndex}"`;
      })
    : [];
  return [
    `count(*) FILTER (WHERE ${_buildIsFilledSql(column)}) AS "sampled_${index}"`,
    `count(${number}) AS "numbers_${index}"`,
    `count(*) FILTER (WHERE ${number} BETWEEN ${EXCEL_SERIAL_RANGE.min} AND ${EXCEL_SERIAL_RANGE.max}) AS "serials_${index}"`,
    ...dateParts,
  ];
}

/**
 * One query, with one result row, for every column's counts and the counts
 * its format is detected from.
 */
function _buildFactsSql(
  options: Readonly<{
    tableName: string;
    columns: readonly DetailedColumn[];
  }>,
): string {
  const table = quoteSqlIdentifier(options.tableName);
  const countParts = [
    'count(*) AS "row_count"',
    ...options.columns.flatMap(_buildCountParts),
  ];
  const countsSql = `SELECT ${countParts.join(", ")} FROM ${table}`;
  const sampleParts = options.columns.flatMap(_buildSampleParts);
  if (sampleParts.length === 0) {
    return countsSql;
  }
  return [
    `WITH "sample" AS (${ColumnProfileSql.buildDateSampleSql(table)})`,
    `SELECT * FROM (${countsSql}) CROSS JOIN (SELECT ${sampleParts.join(", ")} FROM "sample")`,
  ].join(" ");
}

function _toCount(value: unknown): number {
  return Number(value ?? 0);
}

/** The text columns whose whole list is short enough to read. */
function _getListedColumns(
  options: Readonly<{
    columns: readonly DetailedColumn[];
    factsRow: ColumnDetailsRow;
  }>,
): DetailedColumn[] {
  return options.columns.filter((column, index) => {
    const distinctCount = _toCount(options.factsRow[`distinct_${index}`]);
    return (
      _isText(column) &&
      distinctCount > 0 &&
      distinctCount <= MAX_COLUMN_LABELS + APPROXIMATE_COUNT_MARGIN
    );
  });
}

/**
 * One query for the distinct values of the given text columns: at most one
 * more than `MAX_COLUMN_LABELS` each, so a list that is too long shows.
 */
function _buildLabelsSql(
  options: Readonly<{
    tableName: string;
    columns: readonly DetailedColumn[];
  }>,
): string {
  const table = quoteSqlIdentifier(options.tableName);
  return options.columns
    .map((column) => {
      const name = quoteSqlIdentifier(column.name);
      const listSql = `SELECT DISTINCT ${name} AS "label" FROM ${table} WHERE ${_buildIsFilledSql(column)} ORDER BY 1 LIMIT ${MAX_COLUMN_LABELS + 1}`;
      return `SELECT ${quoteSqlLiteral(column.name)} AS "column_name", "label" FROM (${listSql})`;
    })
    .join(" UNION ALL ");
}

function _sortLabels(labels: readonly string[]): string[] {
  return [...labels].sort((left, right) => {
    return left.localeCompare(right);
  });
}

function _makeColumnDetail({
  column,
  index,
  factsRow,
  readLabels,
}: {
  column: DetailedColumn;
  index: number;
  factsRow: ColumnDetailsRow;
  readLabels: readonly string[];
}): ColumnDetail {
  const labels =
    readLabels.length > 0 && readLabels.length <= MAX_COLUMN_LABELS
      ? _sortLabels(readLabels)
      : undefined;
  return {
    name: column.name,
    filledCount: _toCount(factsRow[`filled_${index}`]),
    distinctCount: labels?.length ?? _toCount(factsRow[`distinct_${index}`]),
    isDistinctExact: labels !== undefined,
    format: detectColumnFormat({
      columnName: column.name,
      dataType: column.dataType,
      sample: {
        sampledCount: _toCount(factsRow[`sampled_${index}`]),
        dateCounts: ColumnProfileSql.DATE_FORMATS.map(
          (_format, formatIndex) => {
            return _toCount(factsRow[`date_${index}_${formatIndex}`]);
          },
        ),
        numberCount: _toCount(factsRow[`numbers_${index}`]),
        serialCount: _toCount(factsRow[`serials_${index}`]),
      },
    }),
    labels,
  };
}

/** The details the two queries' rows describe, in the asked order. */
function _makeColumnDetailsFromRows(
  options: Readonly<{
    columns: readonly DetailedColumn[];
    factsRow: ColumnDetailsRow;
    labelRows: readonly ColumnDetailsRow[];
  }>,
): ColumnDetails {
  const { factsRow } = options;
  const rowsByColumn = makeBucketMap(options.labelRows, {
    keyFn: (row) => {
      return String(row.column_name);
    },
  });
  return {
    rowCount: _toCount(factsRow.row_count),
    columns: options.columns.map((column, index) => {
      return _makeColumnDetail({
        column,
        index,
        factsRow,
        readLabels: (rowsByColumn.get(column.name) ?? []).map((row) => {
          return String(row.label);
        }),
      });
    }),
  };
}

/**
 * The DuckDB SQL behind `readColumnDetails`, and the step that turns its
 * rows into `ColumnDetails`. Two queries: one row of counts and format
 * checks, then the distinct values of the text columns short enough to
 * list. Row counts, empty cells, and distinct counts read every row.
 * Formats read a repeatable sample.
 */
export const ColumnDetailsSql = {
  /** One query for every column's counts and format checks. */
  buildFactsSql: _buildFactsSql,

  /** The text columns worth listing, from the facts query's row. */
  getListedColumns: _getListedColumns,

  /** One query for the distinct values of the given text columns. */
  buildLabelsSql: _buildLabelsSql,

  /** The details the two queries' rows describe. */
  makeColumnDetailsFromRows: _makeColumnDetailsFromRows,
};
