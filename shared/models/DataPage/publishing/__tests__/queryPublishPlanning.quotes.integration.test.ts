/** Quoted identifiers and derived-result SQL planning integration tests. */
import { describe, expect, it } from "vitest";
import { getQueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads.ts";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.ts";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings.ts";
import type { PublishDatasetsPlan } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

const DATASET_ID = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
const MISSING_COLUMNS = {
  kind: "missing_chart_columns",
  datasetId: DATASET_ID,
  datasetName: "Cases",
  chartNames: ["Total cases"],
};
const EVERY_COLUMN = {
  kind: "publishes_every_column",
  datasetId: DATASET_ID,
  datasetName: "Cases",
};

function _planQuery(
  options: Readonly<{
    sqlQuery: string;
    availableColumns: readonly string[];
  }>,
): PublishDatasetsPlan {
  return planPublishDatasets({
    settings: PublishSettings.makeEmpty(),
    datasets: [
      {
        id: DATASET_ID,
        name: "Cases",
        availableColumns: options.availableColumns,
      },
    ],
    charts: [
      {
        blockId: "chart-1",
        name: "Total cases",
        datasetIds: [DATASET_ID],
        reads: getQueryReads(options.sqlQuery),
      },
    ],
    maps: [],
    pageFilterColumns: [],
  });
}

describe("query-to-plan SQL dependency integration (quoted identifiers)", () => {
  it("counts rows when a stored field matches the ordering alias", () => {
    const plan = _planQuery({
      sqlQuery: `SELECT COUNT(*) AS n FROM "d" ORDER BY n`,
      availableColumns: ["county", "n", "notes"],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toBe("all");
    expect(plan.warnings).toEqual([EVERY_COLUMN]);
  });

  it.each(["All cases", "cases", "*"])(
    "counts rows with the constant label %s",
    (label) => {
      const sqlQuery = `SELECT '${label}' AS label, COUNT(*) AS n FROM "d"`;
      const plan = _planQuery({
        sqlQuery,
        availableColumns: ["county", "cases", "notes"],
      });

      expect(getQueryReads(sqlQuery)).toMatchObject({
        kind: "columns",
        columns: [],
        aliases: ["label", "n"],
      });
      expect(plan.blockers).toEqual([]);
      expect(plan.datasets[0]?.columns).toBe("all");
      expect(plan.warnings).toEqual([EVERY_COLUMN]);
    },
  );

  it.each([
    `WITH totals(n) AS (SELECT COUNT(*) FROM "d") SELECT n FROM totals`,
    `SELECT n AS n FROM (SELECT COUNT(*) AS n FROM "d") AS totals`,
    `WITH totals AS (SELECT 'All cases' AS label, COUNT(*) AS n FROM "d") SELECT label, n FROM totals`,
  ])("counts rows through a derived result: %s", (sqlQuery) => {
    const plan = _planQuery({
      sqlQuery,
      availableColumns: ["county", "cases", "notes"],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toBe("all");
    expect(plan.warnings).toEqual([EVERY_COLUMN]);
  });

  it.each(["All cases", "*"])(
    "requires the quoted source identifier %s",
    (columnName) => {
      const plan = _planQuery({
        sqlQuery: `SELECT "${columnName}" AS label FROM "d"`,
        availableColumns: ["county", "notes"],
      });

      expect(plan.blockers).toEqual([MISSING_COLUMNS]);
      expect(plan.warnings).toEqual([]);
    },
  );

  it.each(["All cases", "*"])(
    "publishes the available quoted source identifier %s",
    (columnName) => {
      const plan = _planQuery({
        sqlQuery: `SELECT "${columnName}" AS label FROM "d"`,
        availableColumns: [columnName, "notes"],
      });

      expect(plan.blockers).toEqual([]);
      expect(plan.datasets[0]?.columns).toEqual([columnName]);
      expect(plan.warnings).toEqual([]);
    },
  );

  it("keeps a source reference whose name also appears as a string literal", () => {
    const plan = _planQuery({
      sqlQuery: `SELECT 'county' AS label, county, COUNT(*) AS n FROM "d" GROUP BY county`,
      availableColumns: ["county", "notes"],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(["county"]);
  });
});
