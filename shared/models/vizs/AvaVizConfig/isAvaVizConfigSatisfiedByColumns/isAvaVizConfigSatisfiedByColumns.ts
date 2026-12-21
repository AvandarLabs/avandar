import { match } from "ts-pattern";
import { makeUiVizConfigFromAvaVizConfig } from "$/models/vizs/AvaVizConfig/makeUiVizConfigFromAvaVizConfig/makeUiVizConfigFromAvaVizConfig.ts";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult.ts";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig.ts";
import type { UiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types.ts";

/**
 * Whether a name-keyed config has every slot its chart type cannot draw
 * without. A plugin chart's required slots are its plugin's to check.
 */
function _hasRequiredSlots(config: Readonly<UiVizConfig>): boolean {
  return match(config)
    .with({ vizType: "table" }, { vizType: "plugin" }, () => {
      return true;
    })
    .with(
      { vizType: "bar" },
      { vizType: "line" },
      { vizType: "area" },
      (chart) => {
        return chart.xAxisKey !== undefined && chart.series.length > 0;
      },
    )
    .with({ vizType: "radar" }, (chart) => {
      return chart.nameKey !== undefined && chart.series.length > 0;
    })
    .with({ vizType: "scatter" }, { vizType: "bubble" }, (chart) => {
      return chart.series.length > 0;
    })
    .with({ vizType: "pie" }, { vizType: "funnel" }, (chart) => {
      return chart.nameKey !== undefined && chart.valueKey !== undefined;
    })
    .exhaustive();
}

/**
 * Whether a chart config can be drawn in full from a query result: every
 * column it reads is one of `columns`, and every slot its chart type needs is
 * set. A table always can.
 *
 * Use it to decide whether a chart built for one query still fits the result
 * of another, for example when a chat answer replaces the query.
 */
export function isAvaVizConfigSatisfiedByColumns(
  options: Readonly<{
    config: Readonly<AvaVizConfig.T>;
    columns: readonly QueryResult.ColumnWithId[];
  }>,
): boolean {
  const conversion = makeUiVizConfigFromAvaVizConfig(options);
  return conversion.issues.length === 0 && _hasRequiredSlots(conversion.config);
}
