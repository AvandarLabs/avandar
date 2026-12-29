import { objectValues, propNotEq } from "@avandar/utils";
import { P, match } from "ts-pattern";
import { describe, expect, it } from "vitest";
/**
 * Renderer reads follow saved IDs even when `QueryResult` column names change.
 */
import { uuid } from "$/lib/uuid.ts";
import { makeUiVizConfigFromAvaVizConfig } from "$/models/vizs/AvaVizConfig/makeUiVizConfigFromAvaVizConfig/makeUiVizConfigFromAvaVizConfig.ts";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult.ts";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig.ts";
import type { UiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types.ts";

const REVENUE_ID = uuid<QueryColumn.Id>();
const CATEGORY_ID = uuid<QueryColumn.Id>();
const SIZE_ID = uuid<QueryColumn.Id>();
const COLUMNS: QueryResult.ColumnWithId[] = [
  { id: REVENUE_ID, name: "amount", dataType: "double" },
  { id: CATEGORY_ID, name: "period", dataType: "varchar" },
  { id: SIZE_ID, name: "radius", dataType: "double" },
  { id: uuid<QueryColumn.Id>(), name: "revenue", dataType: "double" },
];
const ROW: Record<string, string | number> = {
  amount: 7,
  revenue: 999,
  period: "Q1",
  radius: 3,
};
const SERIES: { key: QueryColumn.Id; label: string; color: string } = {
  key: REVENUE_ID,
  label: "Revenue trend",
  color: "#123456",
};
const CHART_STYLE: NonNullable<
  Extract<AvaVizConfig.T, { vizType: "bar" }>["chartStyle"]
> = { xAxis: { label: "revenue", tickColor: "blue.6" } };

function _readSeriesValues({
  row,
  categoryKey,
  series,
}: {
  row: Readonly<Record<string, string | number>>;
  categoryKey: string | undefined;
  series: ReadonlyArray<{ key: string }>;
}): unknown[] {
  return [
    row[categoryKey!],
    ...series.map((item) => {
      return row[item.key];
    }),
  ];
}

function _readValues({
  config,
  row = ROW,
}: {
  config: UiVizConfig;
  row?: Readonly<Record<string, string | number>>;
}): unknown[] {
  return match(config)
    .with({ vizType: "table" }, () => {
      return Object.values(row);
    })
    .with({ vizType: P.union("bar", "line", "area") }, (chart) => {
      return _readSeriesValues({
        row,
        categoryKey: chart.xAxisKey,
        series: chart.series,
      });
    })
    .with({ vizType: "scatter" }, (chart) => {
      return chart.series.flatMap((series) => {
        return [row[series.xKey], row[series.key]];
      });
    })
    .with({ vizType: "bubble" }, (chart) => {
      return chart.series.flatMap((series) => {
        return [row[series.xKey], row[series.key], row[series.sizeKey]];
      });
    })
    .with({ vizType: "radar" }, (chart) => {
      return _readSeriesValues({
        row,
        categoryKey: chart.nameKey,
        series: chart.series,
      });
    })
    .with({ vizType: P.union("pie", "funnel") }, (chart) => {
      return [row[chart.nameKey!], row[chart.valueKey!]];
    })
    .with({ vizType: "plugin" }, (chart) => {
      return objectValues(chart.columnSettings).map((name) => {
        return row[name!];
      });
    })
    .exhaustive();
}

const CONFIGS: AvaVizConfig.T[] = [
  {
    vizType: "bar",
    xAxisKey: CATEGORY_ID,
    series: [{ ...SERIES, renderAs: "line", curveType: "step" }],
    layout: "stack",
    withLegend: true,
    chartStyle: CHART_STYLE,
  },
  {
    vizType: "line",
    xAxisKey: CATEGORY_ID,
    series: [{ ...SERIES, renderAs: "area", fillOpacity: 0.4 }],
    withLegend: false,
    chartStyle: CHART_STYLE,
  },
  {
    vizType: "area",
    xAxisKey: CATEGORY_ID,
    series: [{ ...SERIES, renderAs: "bar", stackId: "revenue" }],
    layout: "split",
    withLegend: true,
    chartStyle: CHART_STYLE,
  },
  {
    vizType: "scatter",
    series: [{ ...SERIES, xKey: CATEGORY_ID }],
    chartStyle: CHART_STYLE,
  },
  {
    vizType: "bubble",
    series: [{ ...SERIES, xKey: CATEGORY_ID, sizeKey: SIZE_ID }],
    chartStyle: CHART_STYLE,
  },
  {
    vizType: "radar",
    nameKey: CATEGORY_ID,
    series: [{ ...SERIES, strokeWidth: 4, fillOpacity: 0.3 }],
    withLegend: false,
    chartStyle: CHART_STYLE,
  },
  {
    vizType: "pie",
    nameKey: CATEGORY_ID,
    valueKey: REVENUE_ID,
    isDonut: true,
    withLabels: true,
    labelsType: "percent",
    seriesColors: { revenue: "#123456" },
  },
  {
    vizType: "funnel",
    nameKey: CATEGORY_ID,
    valueKey: REVENUE_ID,
    seriesColors: { revenue: "#123456" },
  },
  { vizType: "table" },
  {
    vizType: "plugin",
    pluginId: "avandar.epidemiology",
    pluginVizId: "epicurve",
    columnSettings: { date: CATEGORY_ID, count: REVENUE_ID },
    settings: { interval: "epiWeek" },
  },
];

const PLUGIN_CONFIG = CONFIGS[9] as AvaVizConfig.Plugin;

describe("makeUiVizConfigFromAvaVizConfig", () => {
  it.each(CONFIGS)(
    "reads renamed QueryResult columns for $vizType while preserving presentation",
    (config) => {
      const original = structuredClone(config);
      const uiVizConfigConversion = makeUiVizConfigFromAvaVizConfig({
        config: config,
        columns: COLUMNS,
      });
      const expectedValues =
        config.vizType === "table"
          ? Object.values(ROW)
          : config.vizType === "bubble"
            ? ["Q1", 7, 3]
            : ["Q1", 7];
      expect(_readValues({ config: uiVizConfigConversion.config })).toEqual(
        expectedValues,
      );
      expect(uiVizConfigConversion.issues).toEqual([]);
      expect(config).toEqual(original);
      if ("chartStyle" in config) {
        expect(uiVizConfigConversion.config).toMatchObject({
          chartStyle: CHART_STYLE,
        });
      }
      if ("seriesColors" in config) {
        expect(uiVizConfigConversion.config).toMatchObject({
          seriesColors: { revenue: "#123456" },
        });
      }
    },
  );

  it("reads the saved XY measure after revenue is renamed to amount", () => {
    const uiVizConfigConversion = makeUiVizConfigFromAvaVizConfig({
      config: CONFIGS[0]!,
      columns: COLUMNS,
    });
    if (uiVizConfigConversion.config.vizType !== "bar") {
      throw new Error("Expected bar configuration");
    }
    expect(uiVizConfigConversion.config.series).toEqual([
      { ...SERIES, key: "amount", renderAs: "line", curveType: "step" },
    ]);
    const row = { amount: 7, revenue: 999 };
    expect(
      row[uiVizConfigConversion.config.series[0]!.key as keyof typeof row],
    ).toBe(7);
  });

  it.each([
    { vizType: "scatter", slot: "xKey" },
    { vizType: "scatter", slot: "key" },
    { vizType: "bubble", slot: "xKey" },
    { vizType: "bubble", slot: "key" },
    { vizType: "bubble", slot: "sizeKey" },
  ] as const)(
    "moves $vizType $slot independently of the other coordinates",
    ({ vizType, slot }) => {
      const config: AvaVizConfig.T =
        vizType === "scatter"
          ? { vizType, series: [{ key: REVENUE_ID, xKey: CATEGORY_ID }] }
          : {
              vizType,
              series: [
                { key: REVENUE_ID, xKey: CATEGORY_ID, sizeKey: SIZE_ID },
              ],
            };
      const movedId =
        slot === "sizeKey"
          ? SIZE_ID
          : slot === "xKey"
            ? CATEGORY_ID
            : REVENUE_ID;
      const columns = COLUMNS.map((column) => {
        return {
          ...column,
          name: column.id === movedId ? "moved" : column.name,
        };
      });
      const uiVizConfigConversion = makeUiVizConfigFromAvaVizConfig({
        config: config,
        columns: columns,
      });
      expect(uiVizConfigConversion.config).toMatchObject({
        series: [{ [slot]: "moved" }],
      });
      expect(uiVizConfigConversion.issues).toEqual([]);
      const expectedValues = vizType === "bubble" ? ["Q1", 7, 3] : ["Q1", 7];
      const movedIndex = slot === "xKey" ? 0 : slot === "key" ? 1 : 2;
      expect(
        _readValues({
          config: uiVizConfigConversion.config,
          row: { ...ROW, moved: 42 },
        }),
      ).toEqual(
        expectedValues.map((value, index) => {
          return index === movedIndex ? 42 : value;
        }),
      );
    },
  );

  it.each(
    CONFIGS.filter((config) => {
      return "series" in config;
    }),
  )("omits unusable $vizType series only in output", (config) => {
    const original = structuredClone(config);
    const result = makeUiVizConfigFromAvaVizConfig({
      config: config,
      columns: COLUMNS.filter(propNotEq("id", REVENUE_ID)),
    });
    expect(result.config).toMatchObject({ series: [] });
    expect(result.issues).toContainEqual({
      target: "series.0.key",
      reason: "missing",
    });
    expect(config).toEqual(original);
  });

  it.each(["xKey", "sizeKey"] as const)(
    "omits a bubble with missing $slot instead of using a name match",
    (slot) => {
      const missingId = slot === "xKey" ? CATEGORY_ID : SIZE_ID;
      const columns = COLUMNS.filter(propNotEq("id", missingId));
      columns.push({
        id: uuid<QueryColumn.Id>(),
        name: missingId,
        dataType: "double",
      });
      const result = makeUiVizConfigFromAvaVizConfig({
        config: CONFIGS[4]!,
        columns: columns,
      });
      expect(result.config).toMatchObject({ series: [] });
      expect(result.issues).toEqual([
        { target: `series.0.${slot}`, reason: "missing" },
      ]);
    },
  );

  it.each(
    CONFIGS.filter((config) => {
      return "xAxisKey" in config || "nameKey" in config;
    }),
  )(
    "clears missing $vizType category bindings without a replacement",
    (config) => {
      const result = makeUiVizConfigFromAvaVizConfig({
        config: config,
        columns: COLUMNS.filter(propNotEq("id", CATEGORY_ID)),
      });
      expect(result.config).toHaveProperty(
        "xAxisKey" in config ? "xAxisKey" : "nameKey",
        undefined,
      );
      expect(result.issues).toHaveLength(1);
    },
  );

  it("leaves a plugin column setting unset when its column is missing", () => {
    const result = makeUiVizConfigFromAvaVizConfig({
      config: PLUGIN_CONFIG,
      columns: COLUMNS.filter(propNotEq("id", CATEGORY_ID)),
    });
    expect(result.config).toEqual({
      ...PLUGIN_CONFIG,
      columnSettings: { date: undefined, count: "amount" },
    });
  });

  it.each([undefined, null])(
    "leaves a stored plugin config whose column settings are %s as it is",
    (columnSettings) => {
      /* oxlint-disable-next-line avandar/no-double-assertion --
         AvaVizConfig.Plugin types columnSettings as undefined or an object, so
         TypeScript cannot prove that a stored null is a valid plugin config. */
      const config = {
        ...PLUGIN_CONFIG,
        columnSettings,
      } as unknown as AvaVizConfig.Plugin;
      expect(
        makeUiVizConfigFromAvaVizConfig({ config, columns: COLUMNS }),
      ).toEqual({ config, issues: [] });
    },
  );

  it("reports a missing plugin column setting by its setting key", () => {
    const result = makeUiVizConfigFromAvaVizConfig({
      config: PLUGIN_CONFIG,
      columns: COLUMNS.filter(propNotEq("id", CATEGORY_ID)),
    });
    expect(result.issues).toEqual([
      { target: "columnSettings.date", reason: "missing" },
    ]);
  });
});
