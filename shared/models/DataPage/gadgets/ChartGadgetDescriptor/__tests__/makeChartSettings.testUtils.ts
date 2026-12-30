import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs.ts";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor.ts";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig.ts";

/** Makes saved chart settings for descriptor behavior tests. */
export function makeChartSettings(
  options: Readonly<{
    sql: string;
    question?: string;
    resultColumnNames?: readonly string[];
    vizType?: AvaVizConfig.Type;
  }>,
): ChartGadgetSettings {
  const vizType = options.vizType ?? "bar";
  return {
    query: { sql: options.sql, question: options.question },
    columns: {
      keyedBy: "columnId",
      vizConfig:
        vizType === "plugin"
          ? {
              vizType,
              pluginId: "example.charts",
              pluginVizId: "cases",
              columnSettings: {},
              settings: {},
            }
          : AvaVizConfigs.makeEmptyConfig(vizType),
      registry: {
        version: 1,
        scopeKey: "chart",
        sqlKey: options.sql,
        columns: (options.resultColumnNames ?? ["month", "cases"]).map(
          (name) => {
            return {
              id: `column-${name}` as QueryColumn.Id,
              name,
              dataType: name === "cases" ? "bigint" : "varchar",
            };
          },
        ),
      },
    },
  };
}
