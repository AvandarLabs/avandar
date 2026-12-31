import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { bindChartColumns } from "../ChartGadget/bindChartColumns/bindChartColumns";
import type { ChartGadgetSettings as Settings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";

/** Columns returned by the starting aggregate query. */
export const columns: QueryResult.Column[] = [
  { name: "county", dataType: "varchar" },
  { name: "cases", dataType: "double" },
];
/** Starting aggregate query before a chart's SQL is edited. */
export const sql = "SELECT county, sum(cases) AS cases FROM a GROUP BY 1";

function _makeDraftSeries() {
  return createPartialDoubleForTest<
    Extract<AvaVizConfig.T, { vizType: "bar" }>["series"][number]
  >({
    key: undefined,
    renderAs: "line",
    label: "Still choosing",
    color: "#654321",
  });
}
/** Builds a saved bar chart with a styled series and an unsaved slot. */
export function makeSavedChartSettings({
  query = sql,
  resultColumns = columns,
}: { query?: string; resultColumns?: QueryResult.Column[] } = {}): Settings {
  const first = bindChartColumns({
    blockId: "b",
    settings: {
      query: { sql: query },
      columns: {
        keyedBy: "columnName",
        vizConfig: {
          vizType: "bar",
          layout: "group",
          withLegend: false,
          xAxisKey: resultColumns[0]!.name,
          series: [{ key: resultColumns[1]!.name, renderAs: "bar" }],
        },
      },
    },
    columns: resultColumns,
  });
  return {
    query: { sql: query },
    columns: {
      keyedBy: "columnId",
      registry: { ...first.registry, columns: [...first.registry.columns] },
      vizConfig: {
        ...first.vizConfig,
        vizType: "bar",
        layout: "group",
        withLegend: false,
        xAxisKey: first.columns[0]!.id,
        series: [
          {
            key: first.columns[1]!.id,
            renderAs: "bar",
            label: "Cases!",
            color: "#123456",
          },
          _makeDraftSeries(),
        ],
      },
    },
  };
}
