import { isDefined, isPlainObject, isString, traverse } from "@avandar/utils";
import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { match } from "ts-pattern";
import { getQueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads";
import { analyzeDashboardCharts } from "@/clients/dashboards/analyzeDashboardCharts/analyzeDashboardCharts";
import type {
  PublishChart,
  PublishDatasetPlan,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { AnalyzedDashboardChart } from "@/clients/dashboards/analyzeDashboardCharts/analyzeDashboardCharts";

const BARE_ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/u;
const MAX_DECIMAL_EXPONENT = 400;
const HUGEINT_BOUND = 1n << 127n;
const HUGEINT_DOUBLE_BOUND = "170141183460469231731687303715884105728.0";
const INTEGER_SQL_TYPES =
  "'TINYINT', 'SMALLINT', 'INTEGER', 'BIGINT', 'HUGEINT', 'UTINYINT', 'USMALLINT', 'UINTEGER', 'UBIGINT', 'UHUGEINT'";

function _getPublishChartsFromAnalysis(
  options: Readonly<{
    analyzedCharts: readonly AnalyzedDashboardChart[];
    allDatasetIds: readonly Dataset.Id[];
  }>,
): PublishChart[] {
  const allDatasetIds = new Set(options.allDatasetIds);
  return options.analyzedCharts.map((chart) => {
    if (chart.analysis.status === "error") {
      throw chart.analysis.error;
    }
    return {
      blockId: chart.blockId,
      name: chart.name,
      datasetIds: chart.analysis.datasetIds.filter((id) => {
        return allDatasetIds.has(id);
      }),
      reads: getQueryReads(chart.rawSql),
    };
  });
}

function _getPageFilterColumns(dashboardConfig: unknown): string[] {
  const filterColumns: string[] = [];
  traverse(dashboardConfig, (node) => {
    if (!isPlainObject(node) || node["type"] !== "Filter") {
      return;
    }
    const props = node["props"];
    if (!isPlainObject(props)) {
      return;
    }
    const columnName = props["columnName"];
    if (isString(columnName) && columnName.length > 0) {
      filterColumns.push(columnName);
    }
  });
  return filterColumns;
}

function _formatLiteral(value: string): string {
  return `'${value.replace(/'/gu, "''")}'`;
}

function _quoteSliceColumn(columnName: string): string {
  return `_ava_slice.${quoteSqlIdentifier(columnName)}`;
}

function _getNextCalendarDate(dateString: string): string | undefined {
  if (!BARE_ISO_DATE_REGEX.test(dateString)) {
    return undefined;
  }
  const parsed = new Date(`${dateString}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== dateString
  ) {
    return undefined;
  }
  parsed.setUTCDate(parsed.getUTCDate() + 1);
  const nextDate = parsed.toISOString().slice(0, 10);
  // Years past 9999 are written with a sign, which DuckDB cannot read.
  return BARE_ISO_DATE_REGEX.test(nextDate) ? nextDate : undefined;
}

/**
 * The projection for a plan that publishes every column. Naming the required
 * columns in `EXCLUDE` makes the query fail when the base rows lack one of
 * them, instead of publishing a file without it.
 */
function _getAllColumnsProjection(
  requiredOutputColumns: readonly string[] = [],
): string {
  const uniqueRequired = Array.from(
    new Set(
      requiredOutputColumns.filter((columnName) => {
        return columnName.length > 0;
      }),
    ),
  );
  if (uniqueRequired.length === 0) {
    return "*";
  }
  const quotedColumns = uniqueRequired.map(quoteSqlIdentifier).join(", ");
  return `* EXCLUDE (${quotedColumns}), ${quotedColumns}`;
}

function _toPlainDecimal(value: string): string | undefined {
  const parts = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/iu.exec(
    value.trim(),
  );
  const [, sign = "", whole = "", fraction = "", exponentText = "0"] =
    parts ?? [];
  const digits = `${whole}${fraction}`;
  const exponent = Number(exponentText);
  if (digits.length === 0 || Math.abs(exponent) > MAX_DECIMAL_EXPONENT) {
    return undefined;
  }
  const point = whole.length + exponent;
  const padded = digits
    .padStart(digits.length + Math.max(0, -point), "0")
    .padEnd(Math.max(digits.length, point), "0");
  const split = Math.max(0, point);
  const plainWhole = padded.slice(0, split).replace(/^0+/u, "") || "0";
  const plainFraction = padded.slice(split).replace(/0+$/u, "");
  const plain = plainFraction ? `${plainWhole}.${plainFraction}` : plainWhole;
  return sign === "-" && plain !== "0" ? `-${plain}` : plain;
}

function _isExactDouble(plainDecimal: string): boolean {
  return _toPlainDecimal(String(Number(plainDecimal))) === plainDecimal;
}

function _isHugeIntDecimal(plainDecimal: string): boolean {
  return (
    !plainDecimal.includes(".") &&
    BigInt(plainDecimal) > -HUGEINT_BOUND &&
    BigInt(plainDecimal) < HUGEINT_BOUND
  );
}

function _isExactLargeFloat64Integer(plainDecimal: string): boolean {
  const num = Number(plainDecimal);
  if (plainDecimal.includes(".") || !Number.isFinite(num)) {
    return false;
  }
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, num, false);
  const bits = view.getBigUint64(0, false);
  const exponent = Number((bits >> 52n) & 0x7ffn) - 1023;
  if (exponent < 52) {
    return false;
  }
  const fraction = bits & ((1n << 52n) - 1n);
  const integer = ((1n << 52n) | fraction) << BigInt(exponent - 52);
  const signedInteger = bits >> 63n === 1n ? -integer : integer;
  return String(signedInteger) === plainDecimal;
}

function _isInSql({
  expression,
  literals,
}: Readonly<{ expression: string; literals: readonly string[] }>): string {
  return literals.length > 0
    ? `${expression} IN (${literals.join(", ")})`
    : "FALSE";
}

function _isInAsSql({
  text,
  sqlType,
  typed,
}: Readonly<{
  text: string;
  sqlType: string;
  typed: readonly string[];
}>): string {
  return _isInSql({
    expression: `TRY_CAST(${text} AS ${sqlType})`,
    literals: typed.map((value) => {
      return `TRY_CAST(${_formatLiteral(value)} AS ${sqlType})`;
    }),
  });
}

function _getFloatValueFilterSql({
  columnName,
  text,
  decimals,
  encodedValues,
}: Readonly<{
  columnName: string;
  text: string;
  decimals: readonly string[];
  encodedValues: readonly string[];
}>): string {
  const hugeIntDecimals = decimals.filter(_isHugeIntDecimal);
  const largeFloatIntegers = decimals.filter((value) => {
    return !_isHugeIntDecimal(value) && _isExactLargeFloat64Integer(value);
  });
  const fractionalDoubles = decimals.filter((value) => {
    return value.includes(".") && _isExactDouble(value);
  });
  const asDouble = `TRY_CAST(${columnName} AS DOUBLE)`;
  const inHugeIntRange = `isfinite(${asDouble}) AND trunc(${asDouble}) = ${asDouble} AND abs(${asDouble}) < ${HUGEINT_DOUBLE_BOUND}`;
  return `CASE
      WHEN ${inHugeIntRange} THEN ${_isInSql({
        expression: `CAST(TRY_CAST(${columnName} AS HUGEINT) AS VARCHAR)`,
        literals: hugeIntDecimals.map(_formatLiteral),
      })}
      WHEN isfinite(${asDouble}) AND trunc(${asDouble}) = ${asDouble} THEN ${_isInSql(
        {
          expression: asDouble,
          literals: largeFloatIntegers.map((value) => {
            return `TRY_CAST(${_formatLiteral(value)} AS DOUBLE)`;
          }),
        },
      )}
      WHEN isfinite(${asDouble}) THEN ${_isInAsSql({
        text,
        sqlType: "DOUBLE",
        typed: fractionalDoubles,
      })}
      ELSE ${_isInSql({ expression: `encode(${text})`, literals: encodedValues })}
    END`;
}

function _getTemporalValueFilterClauses({
  text,
  type,
  values,
}: Readonly<{
  text: string;
  type: string;
  values: readonly string[];
}>): string {
  const microseconds = values.filter((value) => {
    return !/\.\d{6}\d*[1-9]/u.test(value);
  });
  const nanoseconds = values.filter((value) => {
    return !/\.\d{9}\d*[1-9]/u.test(value);
  });
  const timeValues = microseconds.filter((value) => {
    return /^\s*\d{1,2}:\d{2}/u.test(value);
  });
  return `WHEN ${type} IN ('DATE', 'TIMESTAMP', 'TIMESTAMP_S', 'TIMESTAMP_MS') THEN ${_isInAsSql({ text, sqlType: "TIMESTAMP", typed: microseconds })}
    WHEN ${type} = 'TIMESTAMP_NS' THEN ${_isInAsSql({ text, sqlType: "TIMESTAMP_NS", typed: nanoseconds })}
    WHEN ${type} = 'TIMESTAMP WITH TIME ZONE' THEN ${_isInAsSql({ text, sqlType: "TIMESTAMPTZ", typed: microseconds })}
    WHEN ${type} = 'TIME' THEN ${_isInAsSql({ text, sqlType: "TIME", typed: timeValues })}`;
}

function _getValueFilterSql({
  columnName,
  values,
}: Readonly<{ columnName: string; values: readonly string[] }>): string {
  const text = `CAST(${columnName} AS VARCHAR)`;
  const type = `typeof(${columnName})`;
  const decimals = values.map(_toPlainDecimal).filter(isDefined);
  const encodedValues = values.map((value) => {
    return `encode(${_formatLiteral(value)})`;
  });
  const floatFilterSql = _getFloatValueFilterSql({
    columnName,
    text,
    decimals,
    encodedValues,
  });
  const temporalClauses = _getTemporalValueFilterClauses({
    text,
    type,
    values,
  });
  return `CASE
    WHEN ${type} = 'BOOLEAN' THEN ${_isInSql({
      expression: text,
      literals: values.map((value) => {
        return _formatLiteral(value.trim().toLowerCase());
      }),
    })}
    WHEN ${type} IN ('FLOAT', 'DOUBLE') THEN ${floatFilterSql}
    WHEN ${type} IN (${INTEGER_SQL_TYPES}) OR starts_with(${type}, 'DECIMAL(') THEN ${_isInSql(
      {
        expression: `regexp_replace(regexp_replace(${text}, '^(-?)\\.', '\\10.'), '\\.0*$|(\\.[0-9]*[1-9])0+$', '\\1')`,
        literals: decimals.map(_formatLiteral),
      },
    )}
    ${temporalClauses}
    ELSE ${_isInSql({ expression: `encode(${text})`, literals: encodedValues })}
  END`;
}

function _rowFilterToSql(
  filter: Readonly<PublishSliceConfig.RowFilter>,
): string {
  const columnName = _quoteSliceColumn(filter.columnName);
  const clause = match(filter)
    .with({ kind: "enum" }, ({ values }) => {
      const nonemptyValues = values.filter((value) => {
        return value.length > 0;
      });
      return nonemptyValues.length > 0
        ? _getValueFilterSql({ columnName, values: nonemptyValues })
        : "";
    })
    .with({ kind: "range_number" }, ({ min, max }) => {
      return [
        typeof min === "number" && Number.isFinite(min)
          ? `${columnName} >= ${min}`
          : undefined,
        typeof max === "number" && Number.isFinite(max)
          ? `${columnName} <= ${max}`
          : undefined,
      ]
        .filter(isDefined)
        .join(" AND ");
    })
    .with({ kind: "range_date" }, ({ start, end }) => {
      const nextDate = end ? _getNextCalendarDate(end) : undefined;
      const endClause = end
        ? nextDate !== undefined
          ? `${columnName} < ${_formatLiteral(nextDate)}`
          : `${columnName} <= ${_formatLiteral(end)}`
        : undefined;
      return [
        start ? `${columnName} >= ${_formatLiteral(start)}` : undefined,
        endClause,
      ]
        .filter(isDefined)
        .join(" AND ");
    })
    .exhaustive();
  if (clause.length === 0) {
    throw new Error(`The filter on "${filter.columnName}" has no value.`);
  }
  return `(${clause})`;
}

function _buildSliceSql(
  options: Readonly<{
    baseSelectExpr: string;
    plan: Pick<PublishDatasetPlan, "columns" | "rowFilters">;
    /**
     * Columns the base rows must provide when the plan publishes every
     * column. An explicit column list is projected exactly as planned.
     */
    requiredOutputColumns?: readonly string[];
  }>,
): string {
  const { columns, rowFilters } = options.plan;
  if (columns !== "all" && columns.length === 0) {
    throw new Error("No columns to publish.");
  }
  const projection =
    columns === "all"
      ? _getAllColumnsProjection(options.requiredOutputColumns)
      : columns.map(_quoteSliceColumn).join(", ");
  const innerSql = options.baseSelectExpr.trim().replace(/;\s*$/u, "");
  const whereClause =
    rowFilters.length > 0
      ? ` WHERE ${rowFilters.map(_rowFilterToSql).join(" AND ")}`
      : "";
  return `SELECT ${projection} FROM (${innerSql}) AS _ava_slice${whereClause}`;
}

/**
 * Reads chart and page filter requirements and builds SQL from a dataset's
 * publish plan, for example when preparing files for dashboard publication.
 */
export const DashboardSliceBuilder = {
  /** Builds publish chart inputs from analyzed chart queries. */
  getPublishChartsFromAnalysis: _getPublishChartsFromAnalysis,
  /** Returns each chart's identity, question, datasets and query reads. */
  getPublishChartsFromDashboardConfig: (
    options: Readonly<{
      dashboardConfig: unknown;
      allDatasetIds: readonly Dataset.Id[];
    }>,
  ): PublishChart[] => {
    return _getPublishChartsFromAnalysis({
      analyzedCharts: analyzeDashboardCharts(options.dashboardConfig),
      allDatasetIds: options.allDatasetIds,
    });
  },
  /** Returns the column names targeted by page Filter blocks at any depth. */
  getPageFilterColumnsFromDashboardConfig: _getPageFilterColumns,
  /** Returns publication SQL for the planned columns and row filters. */
  buildSliceSql: _buildSliceSql,
};
