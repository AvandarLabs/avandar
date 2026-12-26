/** SQL dependencies determine the columns and blockers in a publish plan. */
import { describe, expect, it } from "vitest";
import { getQueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads.ts";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.ts";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings.ts";
import type { PublishDatasetsPlan } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types.ts";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig.ts";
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
    slice?: PublishSliceConfig.T;
  }>,
): PublishDatasetsPlan {
  return planPublishDatasets({
    settings:
      options.slice === undefined
        ? PublishSettings.makeEmpty()
        : PublishSettings.withSlice({
            settings: PublishSettings.makeEmpty(),
            datasetId: DATASET_ID,
            slice: options.slice,
          }),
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

describe("query dependencies in publishing", () => {
  it.each([
    `SELECT COUNT(*) AS n, n * 2 AS doubled FROM "d"`,
    `SELECT COUNT(*) AS total, ROUND(total / 7.0, 1) AS per_day FROM "d"`,
    `WITH t AS (SELECT COUNT(*) AS n, n + 1 AS m FROM "d") SELECT n, m FROM t`,
  ])("publishes every column for a count with lateral aliases: %s", (sqlQuery) => {
    const plan = _planQuery({
      sqlQuery,
      availableColumns: ["county", "notes"],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toBe("all");
    expect(plan.warnings).toEqual([EVERY_COLUMN]);
  });

  it.each([
    { availableColumns: ["county", "n", "notes"], columns: ["county", "n"] },
    { availableColumns: ["county", "notes"], columns: ["county"] },
  ])("prefers a physical lateral-alias name when available: $availableColumns", ({ availableColumns, columns }) => {
    const plan = _planQuery({
      sqlQuery: `SELECT county AS n, n * 2 AS doubled FROM "d"`,
      availableColumns,
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(columns);
    expect(plan.warnings).toEqual([]);
  });

  it.each([
    {
      name: "a scalar lookup",
      sqlQuery: `WITH r AS (SELECT region_name AS name, SUM(pop) AS n FROM "b" GROUP BY 1) SELECT county, (SELECT n FROM r WHERE name = region) AS n FROM "a" ORDER BY n, county`,
      columns: ["county", "region"],
    },
    {
      name: "an EXISTS predicate",
      sqlQuery: `WITH r AS (SELECT region_name AS name, SUM(pop) AS n FROM "b" GROUP BY 1) SELECT county, cases FROM "a" WHERE EXISTS (SELECT 1 FROM r WHERE name = region AND n > 10) ORDER BY county`,
      columns: ["county", "region", "cases"],
    },
  ])("publishes the outer region read by $name", ({ sqlQuery, columns }) => {
    const plan = _planQuery({
      sqlQuery,
      availableColumns: ["county", "region", "cases", "notes"],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(columns);
    expect(plan.warnings).toEqual([]);
  });

  it("names the correlated outer region outside a custom selection", () => {
    const plan = _planQuery({
      sqlQuery: `WITH r AS (SELECT region_name AS name, SUM(pop) AS n FROM "b" GROUP BY 1) SELECT county, (SELECT n FROM r WHERE name = region) AS n FROM "a" ORDER BY n, county`,
      availableColumns: ["county", "region", "cases", "notes"],
      slice: { mode: "custom", columns: ["county"], rowFilters: [] },
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.warnings).toEqual([
      {
        kind: "held_back_columns",
        datasetId: DATASET_ID,
        datasetName: "Cases",
        blockId: "chart-1",
        chartName: "Total cases",
        columnNames: ["region"],
      },
    ]);
  });

  describe.each([
    {
      clause: "WHERE",
      sqlQuery: `SELECT county AS name FROM "d" WHERE name = 'stored-a'`,
      availableColumns: ["county", "name", "notes"],
      sourceColumn: "name",
      selectedColumns: ["county"],
      publishedColumns: ["county", "name"],
    },
    {
      clause: "GROUP BY",
      sqlQuery: `SELECT SUM(cases) AS county FROM "d" GROUP BY county`,
      availableColumns: ["county", "cases", "notes"],
      sourceColumn: "county",
      selectedColumns: ["cases"],
      publishedColumns: ["county", "cases"],
    },
    {
      clause: "HAVING",
      sqlQuery: `SELECT SUM(cases) AS county FROM "d" HAVING MAX(county) = 'Kern'`,
      availableColumns: ["county", "cases", "notes"],
      sourceColumn: "county",
      selectedColumns: ["cases"],
      publishedColumns: ["county", "cases"],
    },
    {
      clause: "ORDER BY expression",
      sqlQuery: `SELECT county AS name FROM "d" ORDER BY lower(name)`,
      availableColumns: ["county", "name", "notes"],
      sourceColumn: "name",
      selectedColumns: ["county"],
      publishedColumns: ["county", "name"],
    },
  ])(
    "source columns in $clause",
    ({
      sqlQuery,
      availableColumns,
      sourceColumn,
      selectedColumns,
      publishedColumns,
    }) => {
      it("publishes a physical column that shares a result alias", () => {
        const plan = _planQuery({ sqlQuery, availableColumns });

        expect(plan.blockers).toEqual([]);
        expect(plan.datasets[0]?.columns).toEqual(publishedColumns);
        expect(plan.warnings).toEqual([]);
      });

      it("names a physical dependency outside the author's selection", () => {
        const plan = _planQuery({
          sqlQuery,
          availableColumns,
          slice: { mode: "custom", columns: selectedColumns, rowFilters: [] },
        });

        expect(plan.blockers).toEqual([]);
        expect(plan.datasets[0]?.columns).toEqual(selectedColumns);
        expect(plan.warnings).toEqual([
          {
            kind: "held_back_columns",
            datasetId: DATASET_ID,
            datasetName: "Cases",
            blockId: "chart-1",
            chartName: "Total cases",
            columnNames: [sourceColumn],
          },
        ]);
      });
    },
  );

  it.each([
    {
      clause: "WHERE",
      sqlQuery: `SELECT county AS name FROM "d" WHERE name = 'Alpine'`,
      availableColumns: ["county", "notes"],
      publishedColumns: ["county"],
    },
    {
      clause: "GROUP BY",
      sqlQuery: `SELECT county AS name, COUNT(*) AS n FROM "d" GROUP BY name`,
      availableColumns: ["county", "notes"],
      publishedColumns: ["county"],
    },
    {
      clause: "HAVING",
      sqlQuery: `SELECT SUM(cases) AS county FROM "d" HAVING county > 10`,
      availableColumns: ["cases", "notes"],
      publishedColumns: ["cases"],
    },
    {
      clause: "ORDER BY expression",
      sqlQuery: `SELECT county AS name FROM "d" ORDER BY lower(name)`,
      availableColumns: ["county", "notes"],
      publishedColumns: ["county"],
    },
  ])(
    "uses an alias in $clause when no physical column has that name",
    ({ sqlQuery, availableColumns, publishedColumns }) => {
      const plan = _planQuery({ sqlQuery, availableColumns });

      expect(plan.blockers).toEqual([]);
      expect(plan.datasets[0]?.columns).toEqual(publishedColumns);
      expect(plan.warnings).toEqual([]);
    },
  );

  it("requires the source dependency when WHERE can only use a result alias", () => {
    const plan = _planQuery({
      sqlQuery: `SELECT county AS name FROM "d" WHERE name = 'Alpine'`,
      availableColumns: ["notes"],
    });

    expect(plan.blockers).toEqual([MISSING_COLUMNS]);
  });

  it("warns when source and result dependencies cover the entire schema", () => {
    const plan = _planQuery({
      sqlQuery: `SELECT county AS name FROM "d" WHERE name = 'stored-a'`,
      availableColumns: ["county", "name"],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(["county", "name"]);
    expect(plan.warnings).toEqual([EVERY_COLUMN]);
  });

  it.each<PublishSliceConfig.T>([
    { mode: "all_columns" },
    { mode: "custom", columns: ["county", "name"], rowFilters: [] },
  ])("honors the author's $mode choice across alias bindings", (slice) => {
    const plan = _planQuery({
      sqlQuery: `SELECT county AS name FROM "d" WHERE name = 'stored-a'`,
      availableColumns: ["county", "name"],
      slice,
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.warnings).toEqual([]);
  });

  it("treats an ORDER BY result alias independently of a held-back physical name", () => {
    const plan = _planQuery({
      sqlQuery: `SELECT county AS name FROM "d" ORDER BY name`,
      availableColumns: ["county", "name", "notes"],
      slice: { mode: "custom", columns: ["county"], rowFilters: [] },
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(["county"]);
    expect(plan.warnings).toEqual([]);
  });

  it.each([
    `SELECT SUM(cases) AS cases FROM "d"`,
    `SELECT SUM(CASES) AS cases FROM "d"`,
    `WITH totals(cases) AS (SELECT SUM(cases) FROM "d") SELECT cases FROM totals`,
  ])(
    "requires a physical column even when a result shares its name: %s",
    (sqlQuery) => {
      const plan = _planQuery({
        sqlQuery,
        availableColumns: ["county", "notes"],
      });

      expect(plan.blockers).toEqual([MISSING_COLUMNS]);
      expect(plan.warnings).toEqual([]);
    },
  );

  it("publishes a physical column whose aggregate uses the same name", () => {
    const plan = _planQuery({
      sqlQuery: `SELECT SUM(cases) AS cases FROM "d"`,
      availableColumns: ["county", "cases", "notes"],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(["cases"]);
  });

  it("publishes an available dependency beside an unavailable aggregate column", () => {
    const plan = _planQuery({
      sqlQuery: `SELECT county, SUM(cases) AS cases FROM "d" GROUP BY county`,
      availableColumns: ["county", "notes"],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(["county"]);
  });

  it("publishes the source column when ORDER BY names a result alias", () => {
    const plan = _planQuery({
      sqlQuery: `SELECT county AS name FROM "d" ORDER BY name`,
      availableColumns: ["county", "notes"],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(["county"]);
    expect(plan.warnings).toEqual([]);
  });

  it("requires the source column even when a stored column matches an ORDER BY alias", () => {
    const plan = _planQuery({
      sqlQuery: `SELECT county AS name FROM "d" ORDER BY name`,
      availableColumns: ["name", "notes"],
    });

    expect(plan.blockers).toEqual([MISSING_COLUMNS]);
    expect(plan.warnings).toEqual([]);
  });

  it("selects the source field when another stored field matches the ordering alias", () => {
    const plan = _planQuery({
      sqlQuery: `SELECT county AS name FROM "d" ORDER BY name`,
      availableColumns: ["county", "name", "notes"],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(["county"]);
  });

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
