import { isDefined, isPlainObject, isString, traverse } from "@avandar/utils";
import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { match } from "ts-pattern";
import { getQueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads";
import { collectDataVizNodes } from "@/clients/dashboards/findDashboardTile/findDashboardTile";
import type {
  PublishChart,
  PublishDatasetPlan,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const UUID_REGEX = new RegExp(
  [
    "\\b",
    "[0-9a-f]{8}-",
    "[0-9a-f]{4}-",
    "[1-5][0-9a-f]{3}-",
    "[89ab][0-9a-f]{3}-",
    "[0-9a-f]{12}",
    "\\b",
  ].join(""),
  "gi",
);
const BARE_ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/u;

function _extractDatasetIdsFromSql(sql: string): Dataset.Id[] {
  const datasetIds = Array.from(sql.matchAll(UUID_REGEX)).map((matchResult) => {
    return String(matchResult[0]).toLowerCase() as Dataset.Id;
  });
  return Array.from(new Set(datasetIds));
}

function _getPublishCharts(
  options: Readonly<{
    dashboardConfig: unknown;
    allDatasetIds: readonly Dataset.Id[];
  }>,
): PublishChart[] {
  const allDatasetIds = new Set(options.allDatasetIds);
  return collectDataVizNodes(options.dashboardConfig).flatMap(({ props }) => {
    const blockId = props["id"];
    const nlQuery = props["nlQuery"];
    if (!isString(blockId) || !isPlainObject(nlQuery)) {
      return [];
    }
    const rawSql = nlQuery["rawSql"];
    if (!isString(rawSql) || rawSql.trim().length === 0) {
      return [];
    }
    const prompt = nlQuery["prompt"];
    const sqlQuery = rawSql.trim();
    return [
      {
        blockId,
        name: isString(prompt) && prompt.trim().length > 0 ? prompt : undefined,
        datasetIds: _extractDatasetIdsFromSql(sqlQuery).filter((datasetId) => {
          return allDatasetIds.has(datasetId);
        }),
        reads: getQueryReads(sqlQuery),
      },
    ];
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
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dateString) {
    return undefined;
  }
  parsed.setUTCDate(parsed.getUTCDate() + 1);
  return parsed.toISOString().split("T")[0];
}

function _normalizeValueLiteral(value: string): string {
  return value.toLowerCase()
    .replace(/[ t]00:00:00(?:\.0+)?$/u, "")
    .replace(/(\.\d*?)0+$/u, "$1")
    .replace(/\.$/u, "");
}

function _getValueFilterSql({
  columnName,
  values,
}: Readonly<{ columnName: string; values: readonly string[] }>): string {
  const textColumn = `CAST(${columnName} AS VARCHAR)`;
  // String forms preserve integer and decimal precision during comparison.
  const normalizedColumn = `regexp_replace(regexp_replace(regexp_replace(lower(${textColumn}), '[ t]00:00:00(\\.0+)?$', ''), '(\\.[0-9]*?)0+$', '\\1'), '\\.$', '')`;
  const exactValues = values.map(_formatLiteral).join(", ");
  const normalizedValues = values.map((value) => {
    return _formatLiteral(_normalizeValueLiteral(value));
  }).join(", ");
  return `CASE WHEN typeof(${columnName}) = 'VARCHAR' THEN ${textColumn} IN (${exactValues}) ELSE ${normalizedColumn} IN (${normalizedValues}) END`;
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
  }>,
): string {
  const { columns, rowFilters } = options.plan;
  if (columns !== "all" && columns.length === 0) {
    throw new Error("No columns to publish.");
  }
  const projection =
    columns === "all" ? "*" : columns.map(_quoteSliceColumn).join(", ");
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
  /** Returns each chart's identity, question, datasets and query reads. */
  getPublishCharts: _getPublishCharts,
  /** Returns the column names targeted by page Filter blocks at any depth. */
  getPageFilterColumns: _getPageFilterColumns,
  /** Returns publication SQL for the planned columns and row filters. */
  buildSliceSql: _buildSliceSql,
};
