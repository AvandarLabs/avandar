import { isDefined, propEq } from "@avandar/utils";
import { expect } from "@playwright/test";
import { runSqlOverDataset } from "../dataExplorerFlow";
import { LiveDatasetPageFlow } from "../liveConnectors/LiveDatasetPageFlow";
import { LONG_WAIT } from "../timeouts";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { SavedDataset } from "../saveCloudOnlyDataset";
import type { Page } from "@playwright/test";

const CHECKS = [
  ["cases", "Whole number", "281.67", "bigint", "BIGINT"],
  ["rate", "Decimal", "2.75", "double", "DOUBLE"],
  ["reported_on", "Date", "85 days", "date", "DATE"],
  ["observed_at", "Timestamp", "85 days", "timestamp", "TIMESTAMP"],
] as const;

type Options = Readonly<{
  page: Page;
  dataset: SavedDataset;
  sourceType: DatasetSource.SourceType;
  admin: AvaSupabaseDBClient;
}>;

async function _expectMetadata({
  admin,
  dataset,
  sourceType,
}: Options): Promise<void> {
  const result = await admin
    .from("dataset_columns")
    .select("name,data_type,original_data_type,detected_data_type")
    .eq("dataset_id", dataset.datasetId);
  expect(result.error).toBeNull();
  CHECKS.forEach(([name, , , dataType, originalType]) => {
    const column = result.data?.find(propEq("name", name));
    expect(column?.data_type).toBe(dataType);
    if (sourceType === "postgres_table") {
      expect(column?.original_data_type).toBe(originalType);
      expect(column?.detected_data_type).toBe("VARCHAR");
    }
  });
  if (sourceType === "xlsx_file") {
    expect(result.data?.find(propEq("name", "note"))?.data_type).toBe(
      "varchar",
    );
  }
}

async function _expectSummaries(options: Options): Promise<void> {
  const { page, sourceType } = options;
  await page.getByRole("tab", { name: "Data Summary" }).click();
  for (const [columnName, typeLabel, expectedFigure] of CHECKS) {
    await LiveDatasetPageFlow.expectColumnSummary({
      page,
      columnName,
      typeLabel,
      expectedFigure,
    });
  }
  if (sourceType === "xlsx_file") {
    const note = page.locator("section").filter({
      has: page.getByRole("heading", { name: "note", exact: true }),
    });
    await note.scrollIntoViewIfNeeded();
    await expect(note.getByText("Text", { exact: true })).toBeVisible();
  }
}

async function _expectQuery({
  page,
  dataset,
  sourceType,
}: Options): Promise<void> {
  const relation = `"${dataset.datasetId}"`;
  const extra =
    sourceType === "xlsx_file"
      ? `, (SELECT count(*)::VARCHAR || '|' || typeof(max(seq))
          || '|' || typeof(max(note)) || '|' || arg_max(note,seq)
          || '|' || (count(*) FILTER (WHERE flag IS TRUE))::VARCHAR
          || '|' || (count(*) FILTER (WHERE flag IS FALSE))::VARCHAR
          || '|' || (count(*) FILTER (WHERE flag IS NULL))::VARCHAR
          || '|' || max(seq)::VARCHAR || '|' || typeof(any_value(flag))
          FROM ${relation}) AS extra`
      : "";
  await runSqlOverDataset({
    page,
    datasetName: dataset.datasetName,
    columnName: "cases",
    sql: `
    SELECT typeof(cases) || '|' || typeof(rate) || '|' || typeof(reported_on)
      || '|' || typeof(observed_at) AS types_seen,
      cases::VARCHAR || '|' || rate::VARCHAR || '|' || reported_on::VARCHAR
      || '|' || observed_at::VARCHAR AS values_seen
      ${extra}
    FROM ${relation} WHERE cases = 450
  `,
  });
  const expected = [
    "BIGINT|DOUBLE|DATE|TIMESTAMP",
    "450|2.75|2026-02-14|2026-02-14 13:30:00",
    sourceType === "xlsx_file"
      ? "701|BIGINT|VARCHAR|review last|1|1|699|701|BOOLEAN"
      : undefined,
  ].filter(isDefined);
  await expect(page.getByRole("gridcell")).toHaveText(expected, {
    timeout: LONG_WAIT,
  });
}

/** Checks a saved dataset's summary, metadata, and query values. */
export async function expectSavedDatasetTypes(options: Options): Promise<void> {
  await _expectSummaries(options);
  await _expectMetadata(options);
  await _expectQuery(options);
}
