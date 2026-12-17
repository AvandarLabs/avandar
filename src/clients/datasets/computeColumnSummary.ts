import { sqlTemplate } from "@avandar/utils";
import { match } from "ts-pattern";
import { scalar, singleton } from "@/clients/DuckDbClient/queryResultHelpers";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { notifyDevAlert } from "@/utils/notifications/notifyDevAlert";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

type TextFieldSummary = { type: "text" };

type NumericFieldSummary = {
  type: "number";
  maxValue: number;
  minValue: number;
  averageValue: number;
  stdDev: number;
};

type DateFieldSummary = {
  type: "date";
  mostRecentDate: string;
  oldestDate: string;
  datasetCoverage: string;
};

/** Statistical summary computed for one column of a dataset. */
export type ColumnSummary = {
  name: string;
  distinctValuesCount: number;
  emptyValuesCount: number;
  percentMissingValues: number;
  mostCommonValue: {
    count: number;
    value: string[];
  };
} & (TextFieldSummary | NumericFieldSummary | DateFieldSummary);

type ColumnQueryParams = {
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;
  columnName: string;
  dataType: string;
};

async function _computeNumericSummary(
  params: ColumnQueryParams,
): Promise<NumericFieldSummary> {
  const { datasetId, workspaceId, columnName } = params;
  const {
    max = NaN,
    min = NaN,
    avg = NaN,
    stdDev = NaN,
  } = singleton(
    await WorkspaceQuerySession.runQuery<{
      max: number;
      min: number;
      avg: number;
      stdDev: number;
    }>({
      workspaceId,
      rawSql: sqlTemplate(
        `SELECT
          MAX("$columnName$") as max,
          MIN("$columnName$") as min,
          AVG("$columnName$") as avg,
          STDDEV_SAMP("$columnName$") as stdDev
        FROM "$tableName$"`,
      ).parse({ columnName, tableName: datasetId }),
    }),
  ) ?? {};
  return {
    type: "number",
    maxValue: max,
    minValue: min,
    averageValue: avg,
    stdDev,
  };
}

function _buildDateSummarySql(dataType: string): string {
  if (dataType === "time") {
    return `SELECT
       COALESCE(CAST(MAX("$columnName$") AS VARCHAR), '') AS most_recent,
       COALESCE(CAST(MIN("$columnName$") AS VARCHAR), '') AS oldest,
       NULL AS days
     FROM "$tableName$"
     WHERE "$columnName$" IS NOT NULL`;
  }
  return `SELECT
     COALESCE(CAST(MAX("$columnName$") AS VARCHAR), '') AS most_recent,
     COALESCE(CAST(MIN("$columnName$") AS VARCHAR), '') AS oldest,
     CASE
       WHEN MIN("$columnName$") IS NULL OR MAX("$columnName$") IS NULL THEN 0
       ELSE DATE_DIFF('day',
         CAST(MIN("$columnName$") AS DATE),
         CAST(MAX("$columnName$") AS DATE)
       ) + 1
     END AS days
   FROM "$tableName$"
   WHERE "$columnName$" IS NOT NULL`;
}

async function _computeDateSummary(
  params: ColumnQueryParams,
): Promise<DateFieldSummary> {
  const { datasetId, workspaceId, columnName, dataType } = params;
  const row = singleton(
    await WorkspaceQuerySession.runQuery<{
      most_recent: string | null;
      oldest: string | null;
      days: bigint | number | null;
    }>({
      workspaceId,
      rawSql: sqlTemplate(_buildDateSummarySql(dataType)).parse({
        columnName,
        tableName: datasetId,
      }),
    }),
  ) ?? { most_recent: "", oldest: "", days: 0 };

  const datasetCoverage =
    row.days === null
      ? "Unknown"
      : Number(row.days) === 1
        ? "1 day"
        : `${Number(row.days)} days`;

  return {
    type: "date",
    mostRecentDate: String(row.most_recent ?? ""),
    oldestDate: String(row.oldest ?? ""),
    datasetCoverage,
  };
}

async function _queryMaxValueCount(options: {
  params: ColumnQueryParams;
  nonEmptyClause: string;
}): Promise<bigint> {
  const { params, nonEmptyClause } = options;
  const { datasetId, workspaceId, columnName } = params;
  const maxCountResult = await WorkspaceQuerySession.runQuery<{
    max_count: bigint;
  }>({
    workspaceId,
    rawSql: sqlTemplate(
      `SELECT MAX(cnt) as max_count FROM (
        SELECT COUNT(*) as cnt
        FROM "$tableName$"
        WHERE "$columnName$" IS NOT NULL ${nonEmptyClause}
        GROUP BY "${columnName}"
      )`,
    ).parse({ columnName, tableName: datasetId }),
  });
  return maxCountResult.data[0]?.max_count ?? 0n;
}

async function _computeMostCommonValue(
  params: ColumnQueryParams,
): Promise<{ count: number; value: string[] }> {
  const { datasetId, workspaceId, columnName, dataType } = params;
  const nonEmptyClause =
    dataType === "varchar" ? `AND "$columnName$" <> ''` : "";
  const maxCount = await _queryMaxValueCount({ params, nonEmptyClause });

  const mostCommonValuesQuery = await WorkspaceQuerySession.runQuery<{
    value: unknown;
    count: bigint;
  }>({
    workspaceId,
    rawSql: sqlTemplate(
      `SELECT "$columnName$" AS value, COUNT(*) AS count
       FROM "$tableName$"
       WHERE "$columnName$" IS NOT NULL ${nonEmptyClause}
       GROUP BY "$columnName$"
       HAVING COUNT(*) = $maxCount$
       ORDER BY value
       LIMIT 10`,
    ).parse({ columnName, tableName: datasetId, maxCount }),
  });
  const mostCommonValue = mostCommonValuesQuery.data;
  if (!mostCommonValue || mostCommonValue.length === 0) {
    return { count: 0, value: [] };
  }
  return {
    count: Number(maxCount),
    value: mostCommonValue.map((row) => {
      return String(row.value);
    }),
  };
}

function _computeTypeSpecificSummary(
  params: ColumnQueryParams,
): Promise<TextFieldSummary | NumericFieldSummary | DateFieldSummary> {
  return match(params.dataType)
    .with("varchar", async () => {
      return { type: "text" as const };
    })
    .with("bigint", "double", () => {
      return _computeNumericSummary(params);
    })
    .with("date", "time", "timestamp", () => {
      return _computeDateSummary(params);
    })
    .with("boolean", () => {
      notifyDevAlert("Boolean field summary not implemented");
      throw new Error(`Unsupported data type: ${params.dataType}`);
    })
    .otherwise(() => {
      notifyDevAlert(`Unsupported data type: ${params.dataType}`);
      throw new Error(`Unsupported data type: ${params.dataType}`);
    });
}

/**
 * Computes a single `ColumnSummary` row. Called by both `getSummary` and
 * `getColumnSummary`.
 */
export async function computeColumnSummary(
  params: ColumnQueryParams,
): Promise<ColumnSummary> {
  const { datasetId, workspaceId, columnName, dataType } = params;
  const distinctValuesCount = Number(
    scalar(
      await WorkspaceQuerySession.runQuery<{ count: bigint }>({
        workspaceId,
        rawSql: sqlTemplate(
          'SELECT COUNT(DISTINCT "$columnName$") as count FROM "$tableName$"',
        ).parse({ columnName, tableName: datasetId }),
      }),
    ),
  );
  const emptyValuesCount = Number(
    scalar(
      await WorkspaceQuerySession.runQuery<{ count: bigint }>({
        workspaceId,
        rawSql: sqlTemplate(
          `SELECT COUNT("$columnName$") as count
            FROM "$tableName$"
            WHERE "$columnName$" IS NULL
            ${dataType === "varchar" ? `OR "$columnName$" = ''` : ""}`,
        ).parse({ columnName, tableName: datasetId }),
      }),
    ),
  );
  const mostCommonValue = await _computeMostCommonValue(params);
  const typeSpecificSummary = await _computeTypeSpecificSummary(params);

  return {
    name: columnName,
    distinctValuesCount,
    emptyValuesCount,
    percentMissingValues:
      distinctValuesCount > 0 ? emptyValuesCount / distinctValuesCount : 0,
    mostCommonValue,
    ...typeSpecificSummary,
  };
}
