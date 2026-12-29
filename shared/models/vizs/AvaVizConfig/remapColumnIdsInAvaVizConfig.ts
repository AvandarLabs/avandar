import { identity, isPlainObject, objectValuesMap } from "@avandar/utils";
import { match } from "ts-pattern";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig.ts";

function _mapId({
  mappings,
  id,
}: Readonly<{
  mappings: ReadonlyMap<QueryColumn.Id, QueryColumn.Id>;
  id: QueryColumn.Id;
}>): QueryColumn.Id {
  return mappings.get(id) ?? id;
}

function _mapOptionalId({
  mappings,
  id,
}: Readonly<{
  mappings: ReadonlyMap<QueryColumn.Id, QueryColumn.Id>;
  id: QueryColumn.Id | undefined;
}>): QueryColumn.Id | undefined {
  return id ? _mapId({ mappings, id }) : undefined;
}

function _remapCoordinateChart({
  chart,
  mappings,
}: Readonly<{
  chart: Extract<AvaVizConfig.T, { vizType: "scatter" | "bubble" }>;
  mappings: ReadonlyMap<QueryColumn.Id, QueryColumn.Id>;
}>): Extract<AvaVizConfig.T, { vizType: "scatter" | "bubble" }> {
  if (chart.vizType === "scatter") {
    return {
      ...chart,
      series: chart.series.map((series) => {
        return {
          ...series,
          key: _mapId({ mappings, id: series.key }),
          xKey: _mapId({ mappings, id: series.xKey }),
        };
      }),
    };
  }
  return {
    ...chart,
    series: chart.series.map((series) => {
      return {
        ...series,
        key: _mapId({ mappings, id: series.key }),
        xKey: _mapId({ mappings, id: series.xKey }),
        sizeKey: _mapId({ mappings, id: series.sizeKey }),
      };
    }),
  };
}

function _remapSeriesKeyChart({
  chart,
  mappings,
}: Readonly<{
  chart: Extract<
    AvaVizConfig.T,
    { vizType: "bar" | "line" | "area" | "radar" }
  >;
  mappings: ReadonlyMap<QueryColumn.Id, QueryColumn.Id>;
}>): Extract<AvaVizConfig.T, { vizType: "bar" | "line" | "area" | "radar" }> {
  if (chart.vizType === "radar") {
    return {
      ...chart,
      nameKey: _mapOptionalId({ mappings, id: chart.nameKey }),
      series: chart.series.map((series) => {
        return { ...series, key: _mapId({ mappings, id: series.key }) };
      }),
    };
  }
  return {
    ...chart,
    xAxisKey: _mapOptionalId({ mappings, id: chart.xAxisKey }),
    series: chart.series.map((series) => {
      return { ...series, key: _mapId({ mappings, id: series.key }) };
    }),
  };
}

function _remapPluginChart({
  chart,
  mappings,
}: Readonly<{
  chart: AvaVizConfig.Plugin;
  mappings: ReadonlyMap<QueryColumn.Id, QueryColumn.Id>;
}>): AvaVizConfig.Plugin {
  // A stored config can lack its column settings. Keep it as it is, so
  // the renderer's config check rejects it.
  const storedColumnSettings: unknown = chart.columnSettings;
  if (!isPlainObject(storedColumnSettings)) {
    return chart;
  }
  return {
    ...chart,
    columnSettings: objectValuesMap(chart.columnSettings, (id) => {
      return _mapOptionalId({ mappings, id });
    }),
  };
}

/**
 * Rebinds chart slots to known replacements, for example when parsing a
 * filtered query gives the same projections new IDs. Unmatched slots stay
 * intact so callers can detect an incomplete chart.
 */
export function remapColumnIdsInAvaVizConfig({
  config,
  mappings,
}: Readonly<{
  config: AvaVizConfig.T;
  mappings: ReadonlyMap<QueryColumn.Id, QueryColumn.Id>;
}>): AvaVizConfig.T {
  if (mappings.size === 0) {
    return config;
  }
  return match(config)
    .with({ vizType: "table" }, identity)
    .with({ vizType: "pie" }, { vizType: "funnel" }, (chart) => {
      return {
        ...chart,
        nameKey: _mapOptionalId({ mappings, id: chart.nameKey }),
        valueKey: _mapOptionalId({ mappings, id: chart.valueKey }),
      };
    })
    .with({ vizType: "scatter" }, { vizType: "bubble" }, (chart) => {
      return _remapCoordinateChart({ chart, mappings });
    })
    .with(
      { vizType: "radar" },
      { vizType: "bar" },
      { vizType: "line" },
      { vizType: "area" },
      (chart) => {
        return _remapSeriesKeyChart({ chart, mappings });
      },
    )
    .with({ vizType: "plugin" }, (chart) => {
      return _remapPluginChart({ chart, mappings });
    })
    .exhaustive();
}
