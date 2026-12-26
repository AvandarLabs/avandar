/** Query results agree on full datasets and publication projections. */
import { describe, expect, it } from "vitest";
import { getQueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const DATASET_ID = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
const SOURCE_COLUMNS = ["county", "cases", "name", "notes"];
const ROWS_SQL = `(VALUES
  ('Alpine', 5, 'stored-z', 'a'), ('Alpine', 9, 'stored-a', 'b'),
  ('Kern', 7, 'stored-b', 'c')
) AS t(county, cases, name, notes)`;

describe("query results on publication projections", () => {
  it.each([
    {
      name: "WHERE binds a physical name before a result alias",
      sqlQuery: `SELECT county AS name FROM "d" WHERE name = 'stored-a'`,
      sourceColumns: SOURCE_COLUMNS,
      publishedColumns: ["county", "name"],
      rows: [["Alpine"]],
    },
    {
      name: "GROUP BY binds a physical county before an aggregate alias",
      sqlQuery: `SELECT SUM(cases) AS county FROM "d" GROUP BY county ORDER BY 1`,
      sourceColumns: SOURCE_COLUMNS,
      publishedColumns: ["county", "cases"],
      rows: [["7"], ["14"]],
    },
    {
      name: "HAVING binds a grouped physical county before a result alias",
      sqlQuery: `SELECT SUM(cases) AS county FROM "d" GROUP BY county HAVING county = 'Alpine'`,
      sourceColumns: SOURCE_COLUMNS,
      publishedColumns: ["county", "cases"],
      rows: [["14"]],
    },
    {
      name: "HAVING reads a physical county inside an aggregate",
      sqlQuery: `SELECT SUM(cases) AS county FROM "d" HAVING MAX(county) = 'Kern'`,
      sourceColumns: SOURCE_COLUMNS,
      publishedColumns: ["county", "cases"],
      rows: [["21"]],
    },
    {
      name: "WHERE uses a result alias when the source has no name field",
      sqlQuery: `SELECT county AS name FROM "d" WHERE name = 'Alpine' ORDER BY 1`,
      sourceColumns: ["county", "cases", "notes"],
      publishedColumns: ["county"],
      rows: [["Alpine"], ["Alpine"]],
    },
    {
      name: "GROUP BY uses a result alias when the source has no name field",
      sqlQuery: `SELECT county AS name, COUNT(*) AS n FROM "d" GROUP BY name ORDER BY 1`,
      sourceColumns: ["county", "cases", "notes"],
      publishedColumns: ["county"],
      rows: [
        ["Alpine", "2"],
        ["Kern", "1"],
      ],
    },
    {
      name: "HAVING uses a result alias when the source has no county field",
      sqlQuery: `SELECT SUM(cases) AS county FROM "d" HAVING county > 10`,
      sourceColumns: ["cases", "notes"],
      publishedColumns: ["cases"],
      rows: [["21"]],
    },
    {
      name: "ORDER BY binds the result alias before the physical name",
      sqlQuery: `SELECT county AS name FROM "d" ORDER BY name`,
      sourceColumns: SOURCE_COLUMNS,
      publishedColumns: ["county"],
      rows: [["Alpine"], ["Alpine"], ["Kern"]],
    },
    {
      name: "ORDER BY expressions bind a physical name before a result alias",
      sqlQuery: `SELECT county AS name FROM "d" ORDER BY lower(name)`,
      sourceColumns: SOURCE_COLUMNS,
      publishedColumns: ["county", "name"],
      rows: [["Alpine"], ["Kern"], ["Alpine"]],
    },
    {
      name: "ORDER BY expressions use a result alias when the source has no name field",
      sqlQuery: `SELECT county AS name FROM "d" ORDER BY lower(name)`,
      sourceColumns: ["county", "cases", "notes"],
      publishedColumns: ["county"],
      rows: [["Alpine"], ["Alpine"], ["Kern"]],
    },
  ])("$name", async ({ sqlQuery, sourceColumns, publishedColumns, rows }) => {
    await withDuckDb(async (connection) => {
      await connection.run(
        `CREATE TABLE "d" AS SELECT ${sourceColumns.join(", ")} FROM ${ROWS_SQL}`,
      );
      const fullResult = await connection.runAndReadAll(sqlQuery);
      const fullRows = fullResult.getRows().map((row) => {
        return row.map(String);
      });
      expect(fullRows).toEqual(rows);

      const plan = planPublishDatasets({
        settings: PublishSettings.makeEmpty(),
        datasets: [
          { id: DATASET_ID, name: "Cases", availableColumns: sourceColumns },
        ],
        charts: [
          {
            blockId: "chart-1",
            name: "Cases by county",
            datasetIds: [DATASET_ID],
            reads: getQueryReads(sqlQuery),
          },
        ],
        maps: [],
        pageFilterColumns: [],
      });
      expect(plan.blockers).toEqual([]);
      const columns = plan.datasets[0]?.columns;
      if (columns === undefined) {
        throw new Error("The query must have a dataset plan.");
      }
      const projection = columns === "all" ? "*" : columns.join(", ");
      await connection.run(
        `CREATE VIEW "published" AS SELECT ${projection} FROM "d"`,
      );
      const projectedResult = await connection.runAndReadAll(
        sqlQuery.replace('"d"', '"published"'),
      );

      expect(
        projectedResult.getRows().map((row) => {
          return row.map(String);
        }),
      ).toEqual(fullRows);
      expect(columns).toEqual(publishedColumns);
      expect(plan.warnings).toEqual([]);
    });
  });
});
