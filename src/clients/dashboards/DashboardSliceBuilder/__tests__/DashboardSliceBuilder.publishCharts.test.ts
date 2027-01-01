/** Which charts a dashboard config publishes, and the datasets each reads. */
import { describe, expect, it } from "vitest";
import { getQueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const DS_A = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
const DS_B = "00000000-0000-4000-8000-000000000002" as Dataset.Id;
const DS_C = "00000000-0000-4000-8000-000000000003" as Dataset.Id;

function _makeChart(
  options: Readonly<{
    id: string;
    rawSql?: unknown;
    prompt?: unknown;
  }>,
): unknown {
  return {
    type: "DataViz",
    props: {
      id: options.id,
      nlQuery: { rawSql: options.rawSql, prompt: options.prompt },
    },
  };
}

describe("getPublishChartsFromDashboardConfig", () => {
  it("lists each known dataset once for a chart joining several datasets", () => {
    const rawSql = `SELECT a.county, b.pop FROM "${DS_A}" a JOIN "${DS_B}" b ON a.county = b.name JOIN "${DS_C}" c ON c.county = a.county JOIN "${DS_A}" d ON d.county = a.county`;
    expect(
      DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
        dashboardConfig: {
          content: [
            _makeChart({
              id: "joined",
              rawSql,
              prompt: "Population by county",
            }),
          ],
        },
        allDatasetIds: [DS_A, DS_B],
      }),
    ).toEqual([
      {
        blockId: "joined",
        name: "Population by county",
        datasetIds: [DS_A, DS_B],
        reads: {
          kind: "columns",
          columns: ["county", "pop", "name"],
          aliases: [],
        },
      },
    ]);
  });

  it.each([
    `SELECT * FROM "${DS_A}"`,
    `SELECT COUNT(*) AS n FROM "${DS_A}"`,
    `SELECT county, COUNT(*) AS n FROM "${DS_A}" GROUP BY county ORDER BY n`,
    `SELECT * EXCLUDE (notes) FROM "${DS_A}"`,
  ])("returns the query reads for %s", (rawSql) => {
    expect(
      DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
        dashboardConfig: {
          content: [_makeChart({ id: "chart", rawSql: ` \n${rawSql}\n ` })],
        },
        allDatasetIds: [DS_A],
      }),
    ).toEqual([
      {
        blockId: "chart",
        name: undefined,
        datasetIds: [DS_A],
        reads: getQueryReads(rawSql),
      },
    ]);
  });

  it.each(["", " \n ", undefined, 7])(
    "returns an unnamed chart when its question is %j",
    (prompt) => {
      expect(
        DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
          dashboardConfig: {
            content: [
              _makeChart({
                id: "chart",
                rawSql: `SELECT county FROM "${DS_A}"`,
                prompt,
              }),
            ],
          },
          allDatasetIds: [DS_A],
        }),
      ).toEqual([
        {
          blockId: "chart",
          name: undefined,
          datasetIds: [DS_A],
          reads: { kind: "columns", columns: ["county"], aliases: [] },
        },
      ]);
    },
  );

  it("associates charts only with datasets read by their queries", () => {
    const charts = DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
      dashboardConfig: {
        content: [
          {
            type: "DataViz",
            props: { nlQuery: { rawSql: `SELECT name FROM "${DS_A}"` } },
          },
          _makeChart({
            id: "star",
            rawSql: `SELECT * FROM "${DS_B}" WHERE ref = '${DS_A}' -- ${DS_A}`,
          }),
        ],
      },
      allDatasetIds: [DS_A, DS_B],
    });
    expect(charts).toMatchObject([
      {
        blockId: "unnamed-chart-0",
        datasetIds: [DS_A],
        reads: { kind: "columns", columns: ["name"] },
      },
      { blockId: "star", datasetIds: [DS_B] },
    ]);
  });

  it("returns charts with a nonempty query", () => {
    expect(
      DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
        dashboardConfig: {
          content: [
            _makeChart({ id: "empty", rawSql: " \n " }),
            _makeChart({ id: "missing" }),
            _makeChart({ id: "number", rawSql: 3 }),
            { type: "DataViz", props: { id: "invalid", nlQuery: null } },
            {
              type: "DataViz",
              props: { nlQuery: { rawSql: `SELECT * FROM "${DS_A}"` } },
            },
            _makeChart({ id: "valid", rawSql: `SELECT county FROM "${DS_A}"` }),
          ],
        },
        allDatasetIds: [DS_A],
      }).map(({ blockId }) => {
        return blockId;
      }),
    ).toEqual(["unnamed-chart-0", "valid"]);
  });

  it("finds charts inside Cards, Sections and zones in page order", () => {
    const rawSql = `SELECT county FROM "${DS_A}"`;
    expect(
      DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
        dashboardConfig: {
          content: [
            {
              type: "Section",
              props: {
                content: [
                  _makeChart({ id: "section", rawSql }),
                  {
                    type: "Card",
                    props: { content: [_makeChart({ id: "card", rawSql })] },
                  },
                ],
              },
            },
          ],
          zones: { "legacy:content": [_makeChart({ id: "zone", rawSql })] },
        },
        allDatasetIds: [DS_A],
      }).map(({ blockId }) => {
        return blockId;
      }),
    ).toEqual(["section", "card", "zone"]);
  });

  it.each([
    null,
    undefined,
    {},
    { content: [{ type: "DataViz", props: null }] },
  ])("returns no charts from an empty config %j", (dashboardConfig) => {
    expect(
      DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
        dashboardConfig,
        allDatasetIds: [DS_A],
      }),
    ).toEqual([]);
  });
});
