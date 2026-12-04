import { isPlainObject, objectEntries } from "@avandar/utils";
import { match } from "ts-pattern";

/**
 * An authored visualization field and its position within the configuration.
 */
export type VizColumnSlot<Key extends string> = {
  key: Key | undefined;
  target: string;
};
type SlotSeries<Key extends string> = { key: Key; xKey?: Key; sizeKey?: Key };
type SlotConfig<Key extends string> =
  | { vizType: "table" }
  | {
      vizType: "bar" | "line" | "area";
      xAxisKey?: Key;
      series: ReadonlyArray<SlotSeries<Key>>;
    }
  | { vizType: "radar"; nameKey?: Key; series: ReadonlyArray<SlotSeries<Key>> }
  | { vizType: "scatter" | "bubble"; series: ReadonlyArray<SlotSeries<Key>> }
  | { vizType: "pie" | "funnel"; nameKey?: Key; valueKey?: Key }
  | {
      vizType: "plugin";
      columnSettings: Readonly<Record<string, Key | undefined>>;
    };

function _makeSeriesSlots<Key extends string>({
  series,
  keys,
}: {
  series: ReadonlyArray<SlotSeries<Key>>;
  keys: ReadonlyArray<keyof SlotSeries<Key>>;
}): Array<VizColumnSlot<Key>> {
  return series.flatMap((item, index) => {
    return keys.map((key) => {
      return {
        key: item[key],
        target: `series.${index}.${key}`,
      };
    });
  });
}

function _makePluginSlots<Key extends string>(
  columnSettings: Readonly<Record<string, Key | undefined>>,
): Array<VizColumnSlot<Key>> {
  // A stored plugin config can lack its column settings. It has no slots.
  const storedColumnSettings: unknown = columnSettings;
  if (!isPlainObject(storedColumnSettings)) {
    return [];
  }
  return objectEntries(columnSettings).map(([settingKey, key]) => {
    return { key, target: `columnSettings.${settingKey}` };
  });
}

/**
 * Lists every column slot in a chart config, such as the X axis, a series'
 * size column, or a plugin chart's column setting, with its key and its
 * `target` path (for example `series.0.xKey` or `columnSettings.date`),
 * including slots with no column set. Works on configs keyed by column ID or
 * by `QueryResult` column name.
 *
 * Use it to visit each column a chart reads in one pass, for example to
 * convert every key or to report which slot failed to resolve.
 */
export function makeColumnSlotsFromAvaVizConfig<Key extends string>(
  config: Readonly<SlotConfig<Key>>,
): Array<VizColumnSlot<Key>> {
  return match(config)
    .with({ vizType: "table" }, () => {
      return [];
    })
    .with(
      { vizType: "bar" },
      { vizType: "line" },
      { vizType: "area" },
      (chart) => {
        return [
          { key: chart.xAxisKey, target: "xAxisKey" },
          ..._makeSeriesSlots({ series: chart.series, keys: ["key"] }),
        ];
      },
    )
    .with({ vizType: "radar" }, (chart) => {
      return [
        { key: chart.nameKey, target: "nameKey" },
        ..._makeSeriesSlots({ series: chart.series, keys: ["key"] }),
      ];
    })
    .with({ vizType: "scatter" }, (chart) => {
      return _makeSeriesSlots({ series: chart.series, keys: ["key", "xKey"] });
    })
    .with({ vizType: "bubble" }, (chart) => {
      return _makeSeriesSlots({
        series: chart.series,
        keys: ["key", "xKey", "sizeKey"],
      });
    })
    .with({ vizType: "pie" }, { vizType: "funnel" }, (chart) => {
      return [
        { key: chart.nameKey, target: "nameKey" },
        { key: chart.valueKey, target: "valueKey" },
      ];
    })
    .with({ vizType: "plugin" }, (chart) => {
      return _makePluginSlots(chart.columnSettings);
    })
    .exhaustive();
}
