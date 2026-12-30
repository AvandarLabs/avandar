import { describe, expect, it } from "vitest";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { bindChartColumns } from "./bindChartColumns";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";

const columns: QueryResult.Column[] = [
  { name: "county", dataType: "varchar" },
  { name: "cases", dataType: "bigint" },
];
const sql = 'SELECT "county", sum("cases") AS "cases" FROM "a" GROUP BY 1';
const chart = (query: string): ChartGadgetSettings => {
  return {
    query: { sql: query },
    columns: {
      keyedBy: "columnName",
      vizConfig: {
        vizType: "bar",
        layout: "group",
        withLegend: false,
        xAxisKey: "county",
        series: [{ key: "cases", renderAs: "bar" }],
      },
    },
  };
};

describe("bindChartColumns", () => {
  it("keeps column IDs when a selected expression is renamed", () => {
    const first = bindChartColumns({
      blockId: "b",
      settings: chart(sql),
      columns,
    });
    const second = bindChartColumns({
      blockId: "b",
      settings: {
        query: { sql: sql.replace('AS "cases"', 'AS "total"') },
        columns: {
          keyedBy: "columnId",
          vizConfig: first.vizConfig,
          registry: { ...first.registry, columns: [...first.registry.columns] },
        },
      },
      columns: [columns[0]!, { ...columns[1]!, name: "total" }],
    });
    expect(
      second.columns.map((column) => {
        return column.id;
      }),
    ).toEqual(
      first.columns.map((column) => {
        return column.id;
      }),
    );
  });
  it("binds a chart whose settings name columns", () => {
    const bound = bindChartColumns({
      blockId: "b",
      settings: chart(sql),
      columns,
    });
    expect(
      AvaVizConfigs.toUiVizConfig({
        config: bound.vizConfig,
        columns: bound.columns,
      }).config,
    ).toMatchObject({ vizType: "bar", xAxisKey: "county" });
  });
});
