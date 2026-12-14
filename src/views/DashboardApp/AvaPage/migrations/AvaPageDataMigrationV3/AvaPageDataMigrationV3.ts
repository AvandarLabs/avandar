import { transformProps } from "@puckeditor/core";
import { match } from "ts-pattern";
import type {
  V2_AvaPageData,
  V2_AvaPageRootProps,
  V2_VizConfig,
  V3_AvaPageData,
  V3_AvaPageRootProps,
  V3_PBlockPropsRegistry,
  V3_VizConfig,
} from "@/views/DashboardApp/AvaPage/migrations/AvaPageDataMigrationV3/AvaPageDataMigrationV3.types";
import type { AvaPageDataMigration } from "@/views/DashboardApp/AvaPage/migrations/AvaPageDataMigrator";

const SCHEMA_VERSION = 3;

function _upgradeLineOrAreaViz(
  v2: Extract<V2_VizConfig, { vizType: "line" | "area" }>,
): Extract<V3_VizConfig, { vizType: "line" | "area" }> {
  if (v2.vizType === "line") {
    return {
      vizType: "line",
      xAxisKey: v2.xAxisKey,
      series:
        v2.yAxisKey === undefined
          ? []
          : [
              {
                renderAs: "line",
                key: v2.yAxisKey,
                color: v2.color,
                curveType: v2.curveType,
              },
            ],
      withLegend: v2.withLegend,
    };
  }
  return {
    vizType: "area",
    xAxisKey: v2.xAxisKey,
    series:
      v2.yAxisKey === undefined
        ? []
        : [
            {
              renderAs: "area",
              key: v2.yAxisKey,
              color: v2.color,
              curveType: v2.curveType,
              fillOpacity: 0.6,
            },
          ],
    layout: "default",
    withLegend: v2.withLegend,
  };
}

function _upgradeProportionalViz(
  v2: Extract<V2_VizConfig, { vizType: "pie" | "funnel" | "radar" }>,
): Extract<V3_VizConfig, { vizType: "pie" | "funnel" | "radar" }> {
  return match(v2)
    .returnType<
      Extract<V3_VizConfig, { vizType: "pie" | "funnel" | "radar" }>
    >()
    .with({ vizType: "pie" }, (pie) => {
      return {
        vizType: "pie",
        nameKey: pie.nameKey,
        valueKey: pie.valueKey,
        isDonut: pie.isDonut,
        withLabels: pie.withLabels,
        labelsType: pie.labelsType,
        seriesColors: pie.seriesColors,
      };
    })
    .with({ vizType: "funnel" }, (funnel) => {
      return {
        vizType: "funnel",
        nameKey: funnel.nameKey,
        valueKey: funnel.valueKey,
        seriesColors: funnel.seriesColors,
      };
    })
    .with({ vizType: "radar" }, (radar) => {
      return {
        vizType: "radar",
        nameKey: radar.nameKey,
        series:
          radar.valueKey === undefined
            ? []
            : [{ key: radar.valueKey, color: radar.color }],
        withLegend: true,
      };
    })
    .exhaustive();
}

function _upgradeScatterOrBubbleViz(
  v2: Extract<V2_VizConfig, { vizType: "scatter" | "bubble" }>,
): Extract<V3_VizConfig, { vizType: "scatter" | "bubble" }> {
  const hasAxes = v2.xAxisKey !== undefined && v2.yAxisKey !== undefined;
  if (v2.vizType === "scatter") {
    return {
      vizType: "scatter",
      series: hasAxes ? [{ xKey: v2.xAxisKey!, key: v2.yAxisKey! }] : [],
    };
  }
  return {
    vizType: "bubble",
    series: hasAxes
      ? [
          {
            xKey: v2.xAxisKey!,
            key: v2.yAxisKey!,
            sizeKey: v2.sizeKey ?? v2.yAxisKey!,
          },
        ]
      : [],
  };
}

function _upgradeVizConfig(v2: V2_VizConfig): V3_VizConfig {
  return match(v2)
    .returnType<V3_VizConfig>()
    .with({ vizType: "table" }, () => {
      return { vizType: "table" };
    })
    .with({ vizType: "bar" }, (bar) => {
      return {
        vizType: "bar",
        xAxisKey: bar.xAxisKey,
        series:
          bar.yAxisKey === undefined
            ? []
            : [{ renderAs: "bar", key: bar.yAxisKey, color: bar.color }],
        layout: "group",
        withLegend: bar.withLegend,
      };
    })
    .with({ vizType: "line" }, { vizType: "area" }, _upgradeLineOrAreaViz)
    .with(
      { vizType: "pie" },
      { vizType: "funnel" },
      { vizType: "radar" },
      _upgradeProportionalViz,
    )
    .with(
      { vizType: "scatter" },
      { vizType: "bubble" },
      _upgradeScatterOrBubbleViz,
    )
    .exhaustive();
}

function _downgradeCartesianViz(
  curr: Extract<V3_VizConfig, { vizType: "bar" | "line" | "area" }>,
): Extract<V2_VizConfig, { vizType: "bar" | "line" | "area" }> {
  const first = curr.series[0];
  if (curr.vizType === "bar") {
    return {
      vizType: "bar",
      xAxisKey: curr.xAxisKey,
      yAxisKey: first?.key,
      withLegend: curr.withLegend,
      color: first?.color,
    };
  }
  const curveType =
    first?.renderAs === curr.vizType
      ? (first.curveType ?? "monotone")
      : "monotone";
  return {
    vizType: curr.vizType,
    xAxisKey: curr.xAxisKey,
    yAxisKey: first?.key,
    withLegend: curr.withLegend,
    curveType,
    color: first?.color,
  };
}

function _downgradeProportionalViz(
  curr: Extract<V3_VizConfig, { vizType: "pie" | "funnel" | "radar" }>,
): Extract<V2_VizConfig, { vizType: "pie" | "funnel" | "radar" }> {
  return match(curr)
    .returnType<
      Extract<V2_VizConfig, { vizType: "pie" | "funnel" | "radar" }>
    >()
    .with({ vizType: "pie" }, (pie) => {
      return {
        vizType: "pie",
        nameKey: pie.nameKey,
        valueKey: pie.valueKey,
        isDonut: pie.isDonut,
        withLabels: pie.withLabels,
        labelsType: pie.labelsType,
        seriesColors: pie.seriesColors,
      };
    })
    .with({ vizType: "funnel" }, (funnel) => {
      return {
        vizType: "funnel",
        nameKey: funnel.nameKey,
        valueKey: funnel.valueKey,
        seriesColors: funnel.seriesColors,
      };
    })
    .with({ vizType: "radar" }, (radar) => {
      const first = radar.series[0];
      return {
        vizType: "radar",
        nameKey: radar.nameKey,
        valueKey: first?.key,
        color: first?.color,
      };
    })
    .exhaustive();
}

function _downgradeVizConfig(curr: V3_VizConfig): V2_VizConfig {
  return match(curr)
    .returnType<V2_VizConfig>()
    .with({ vizType: "table" }, () => {
      return { vizType: "table" };
    })
    .with(
      { vizType: "bar" },
      { vizType: "line" },
      { vizType: "area" },
      _downgradeCartesianViz,
    )
    .with(
      { vizType: "pie" },
      { vizType: "funnel" },
      { vizType: "radar" },
      _downgradeProportionalViz,
    )
    .with({ vizType: "scatter" }, (scatter) => {
      const first = scatter.series[0];
      return {
        vizType: "scatter",
        xAxisKey: first?.xKey,
        yAxisKey: first?.key,
      };
    })
    .with({ vizType: "bubble" }, (bubble) => {
      const first = bubble.series[0];
      return {
        vizType: "bubble",
        xAxisKey: first?.xKey,
        yAxisKey: first?.key,
        sizeKey: first?.sizeKey,
      };
    })
    .exhaustive();
}

/**
 * Upgrade from dashboard v2 to v3.
 *
 * Replaces single-key viz configs (e.g. `{ vizType: "bar", yAxisKey:
 * "value", color: "#f00" }`) with the series-array shape (e.g. `{
 * vizType: "bar", series: [{ renderAs: "bar", key: "value", color:
 * "#f00" }], layout: "group" }`) so each viz host can render multiple
 * series with independent settings.
 *
 * Radar gains a `series` array as well; pie / funnel / scatter / bubble
 * keep their existing shapes.
 */
export const AvaPageDataMigrationV3 = {
  downgradedVersion: 2,
  upgradedVersion: SCHEMA_VERSION,

  upgrade: (prevData: V2_AvaPageData): V3_AvaPageData => {
    // The current PBlock registry has gained keys since v2 was frozen
    // (`Filter`, etc.). Puck's `transformProps` constraint requires the
    // input registry to be a superset of those keys, so we cast the
    // input registry to V3's wider shape. Real v2 data can never carry
    // those new block types.
    return transformProps<
      V3_PBlockPropsRegistry,
      V2_AvaPageRootProps,
      V3_PBlockPropsRegistry,
      V3_AvaPageRootProps
    >(prevData as unknown as V3_AvaPageData, {
      root: (props) => {
        return {
          ...props,
          // v3 root props added theme + typography; v2 dashboards
          // predate them, so default to the unbranded presets.
          theme: "default" as const,
          typography: "system" as const,
          schemaVersion: SCHEMA_VERSION,
        };
      },
      // Cast: the input registry is V3 (puck's invariance), but real v2
      // data carries V2_VizConfig. The cast keeps the helper's input
      // tightly typed at V2.
      DataViz: ((props: {
        nlQuery: unknown;
        vizType: unknown;
        vizConfig: unknown;
      }) => {
        return {
          nlQuery: props.nlQuery,
          vizType: props.vizType,
          vizConfig: _upgradeVizConfig(props.vizConfig as V2_VizConfig),
        };
      }) as unknown as (
        props: V3_PBlockPropsRegistry["DataViz"],
      ) => V3_PBlockPropsRegistry["DataViz"],
    });
  },

  downgrade: (currData: V3_AvaPageData): V2_AvaPageData => {
    // V2 didn't know about the newer block types (e.g. `Filter`). For
    // the downgrade we still hand puck the V3 registry shape so the
    // generics line up, then cast the result back to `V2_AvaPageData`
    // at the boundary. Callers that rely on v1 data structure should
    // strip / drop unknown blocks before re-serialising.
    return transformProps<
      V3_PBlockPropsRegistry,
      V3_AvaPageRootProps,
      V3_PBlockPropsRegistry,
      V2_AvaPageRootProps
    >(currData, {
      root: (props) => {
        // Strip v3-only fields when downgrading.
        const { theme: _theme, typography: _typography, ...v2Props } = props;
        return { ...v2Props, schemaVersion: 2 };
      },
      // Cast through `unknown` because the V2 viz config shape (the
      // return value) is narrower than the V3 viz config the function
      // signature expects: puck's transform-prop typing is invariant
      // on the registry argument.
      DataViz: ((props: V3_PBlockPropsRegistry["DataViz"]) => {
        return {
          nlQuery: props.nlQuery,
          vizType: props.vizType,
          vizConfig: _downgradeVizConfig(props.vizConfig),
        };
      }) as unknown as (
        props: V3_PBlockPropsRegistry["DataViz"],
      ) => V3_PBlockPropsRegistry["DataViz"],
    }) as unknown as V2_AvaPageData;
  },
} satisfies AvaPageDataMigration<V2_AvaPageData, V3_AvaPageData>;
