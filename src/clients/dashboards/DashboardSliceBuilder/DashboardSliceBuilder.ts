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

function _rowFilterToSql(
  filter: Readonly<PublishSliceConfig.RowFilter>,
): string {
  const columnName = quoteSqlIdentifier(filter.columnName);
  const clause = match(filter)
    .with({ kind: "enum" }, ({ values }) => {
      const nonemptyValues = values.filter((value) => {
        return value.length > 0;
      });
      return nonemptyValues.length > 0
        ? `${columnName} IN (${nonemptyValues.map(_formatLiteral).join(", ")})`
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
      return [
        start ? `${columnName} >= ${_formatLiteral(start)}` : undefined,
        end ? `${columnName} <= ${_formatLiteral(end)}` : undefined,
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
    columns === "all" ? "*" : columns.map(quoteSqlIdentifier).join(", ");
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
