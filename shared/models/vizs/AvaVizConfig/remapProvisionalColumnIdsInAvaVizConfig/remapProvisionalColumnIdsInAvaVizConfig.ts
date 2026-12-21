import {
  identity,
  isPlainObject,
  objectValuesMap,
  propEq,
} from "@avandar/utils";
import { match } from "ts-pattern";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";
import type { QueryResultColumnBindingRegistry } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types.ts";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig.ts";

function _createTransitionMap({
  previous,
  current,
}: {
  previous: QueryResultColumnBindingRegistry;
  current: QueryResultColumnBindingRegistry;
}): Map<QueryColumn.Id, QueryColumn.Id> {
  const mappings = new Map<QueryColumn.Id, QueryColumn.Id>();
  if (previous.scopeKey !== current.scopeKey) {
    return mappings;
  }
  previous.columns.forEach((column) => {
    if (
      !column.sqlExpressionKey ||
      column.expressionKey !== column.sqlExpressionKey
    ) {
      return;
    }
    const oldMatches = previous.columns.filter(
      propEq("sqlExpressionKey", column.sqlExpressionKey),
    );
    const newMatches = current.columns.filter((candidate) => {
      return (
        candidate.sqlExpressionKey === column.sqlExpressionKey &&
        candidate.expressionKey !== candidate.sqlExpressionKey
      );
    });
    const matches =
      oldMatches.length === 1 && newMatches.length === 1
        ? newMatches
        : newMatches.filter((candidate) => {
            return (
              candidate.name === column.name &&
              oldMatches.filter(propEq("name", column.name)).length === 1
            );
          });
    if (matches.length === 1) {
      mappings.set(column.id, matches[0]!.id);
    }
  });
  return mappings;
}

function _mapId({
  mappings,
  id,
}: {
  mappings: ReadonlyMap<QueryColumn.Id, QueryColumn.Id>;
  id: QueryColumn.Id;
}): QueryColumn.Id {
  return mappings.get(id) ?? id;
}

function _mapOptionalId({
  mappings,
  id,
}: {
  mappings: ReadonlyMap<QueryColumn.Id, QueryColumn.Id>;
  id: QueryColumn.Id | undefined;
}): QueryColumn.Id | undefined {
  return id ? _mapId({ mappings, id }) : undefined;
}

function _remapCoordinateChart({
  chart,
  mappings,
}: {
  chart: Extract<AvaVizConfig.T, { vizType: "scatter" | "bubble" }>;
  mappings: ReadonlyMap<QueryColumn.Id, QueryColumn.Id>;
}): Extract<AvaVizConfig.T, { vizType: "scatter" | "bubble" }> {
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
}: {
  chart: Extract<
    AvaVizConfig.T,
    { vizType: "bar" | "line" | "area" | "radar" }
  >;
  mappings: ReadonlyMap<QueryColumn.Id, QueryColumn.Id>;
}): Extract<AvaVizConfig.T, { vizType: "bar" | "line" | "area" | "radar" }> {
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
}: {
  chart: AvaVizConfig.Plugin;
  mappings: ReadonlyMap<QueryColumn.Id, QueryColumn.Id>;
}): AvaVizConfig.Plugin {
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
 * Replaces provisional SQL column IDs in a chart config with the IDs of the
 * same expressions in the current result, when that match is unique. Slots
 * without a unique match keep their ID.
 *
 * Use it when a new result's column bindings replace the previous ones for
 * the same query owner, for example so a chart built on a raw SQL result
 * keeps its columns once those columns get query builder IDs.
 */
export function remapProvisionalColumnIdsInAvaVizConfig({
  config,
  previous,
  current,
}: Readonly<{
  config: AvaVizConfig.T;
  previous: QueryResultColumnBindingRegistry;
  current: QueryResultColumnBindingRegistry;
}>): AvaVizConfig.T {
  return remapColumnIdsInAvaVizConfig({
    config,
    mappings: _createTransitionMap({ previous, current }),
  });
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
