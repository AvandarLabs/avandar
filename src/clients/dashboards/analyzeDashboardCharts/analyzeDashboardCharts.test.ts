import { describe, expect, it } from "vitest";
import { analyzeDashboardCharts } from "./analyzeDashboardCharts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("analyzeDashboardCharts", () => {
  it("assigns unused positional identities and reads only table references", () => {
    const charts = analyzeDashboardCharts({
      content: [
        {
          type: "DataViz",
          props: {
            nlQuery: {
              rawSql: `SELECT * FROM "${B}" WHERE ref = '${A}' -- ${A}\n/* ${A} */`,
            },
          },
        },
        {
          type: "DataViz",
          props: {
            id: "unnamed-chart-0",
            nlQuery: { rawSql: `SELECT name FROM "${A}"` },
          },
        },
      ],
    });
    expect(charts).toMatchObject([
      {
        blockId: "unnamed-chart-1",
        analysis: { status: "ok", datasetIds: [B] },
      },
      {
        blockId: "unnamed-chart-0",
        analysis: { status: "ok", datasetIds: [A] },
      },
    ]);
  });

  it("reports dynamic queries without throwing", () => {
    expect(
      analyzeDashboardCharts({
        content: [
          {
            type: "DataViz",
            props: {
              nlQuery: { rawSql: "SELECT * FROM query_table(dataset_name)" },
            },
          },
        ],
      }),
    ).toMatchObject([
      {
        blockId: "unnamed-chart-0",
        analysis: {
          status: "error",
          reason: "dynamic-query",
          error: expect.any(Error),
        },
      },
    ]);
  });
});
