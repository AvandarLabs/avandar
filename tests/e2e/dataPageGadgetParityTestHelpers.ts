import { expect } from "@playwright/test";
import type { SeededVizConfig } from "./helpers/createDataPageWithDataVizBlock";
import type { Locator } from "@playwright/test";

function _lineOrAreaConfig(
  config: Extract<SeededVizConfig, { vizType: "line" | "area" }>,
): object {
  return {
    vizType: config.vizType,
    xAxisKey: config.xAxisKey,
    series: [
      {
        renderAs: config.vizType,
        key: config.yAxisKey,
        curveType: config.curveType,
        ...(config.vizType === "area" ? { fillOpacity: 0.6 } : {}),
      },
    ],
    withLegend: config.withLegend,
    ...(config.vizType === "area" ? { layout: "default" } : {}),
  };
}
/** Converts fixture settings into the current chart config format. */
export function makeCurrentGadgetConfigFromSeededVizConfig(
  config: SeededVizConfig,
): object {
  switch (config.vizType) {
    case "bar":
      return {
        vizType: config.vizType,
        xAxisKey: config.xAxisKey,
        series: [{ renderAs: "bar", key: config.yAxisKey }],
        withLegend: config.withLegend,
      };
    case "line":
    case "area":
      return _lineOrAreaConfig(config);
    case "scatter":
      return {
        vizType: config.vizType,
        series: [{ xKey: config.xAxisKey, key: config.yAxisKey }],
      };
    case "bubble":
      return {
        vizType: config.vizType,
        series: [
          {
            xKey: config.xAxisKey,
            key: config.yAxisKey,
            sizeKey: config.sizeKey,
          },
        ],
      };
    case "radar":
      return {
        vizType: config.vizType,
        nameKey: config.nameKey,
        series: [{ key: config.valueKey }],
        withLegend: true,
      };
    default:
      return config;
  }
}

function _relativeRectangles(
  paths: Element[],
  kind: "plugin" | "funnel",
): number[] {
  const values = paths.map((path) => {
    return Number(path.getAttribute(kind === "plugin" ? "height" : "width"));
  });
  return values.map((value) => {
    return value / Math.max(...values);
  });
}

function _relativePoints(paths: Element[]): number[] {
  function fractions(values: number[]): number[] {
    const minimum = Math.min(...values);
    const span = Math.max(...values) - minimum;
    return values.map((value) => {
      return span ? (value - minimum) / span : 0;
    });
  }
  const points = paths
    .map((path) => {
      return {
        x: Number(path.getAttribute("cx")),
        y: Number(path.getAttribute("cy")),
        size: Number(path.getAttribute("z")),
      };
    })
    .sort((a, b) => {
      return a.x - b.x;
    });
  return [
    ...fractions(
      points.map((p) => {
        return p.x;
      }),
    ),
    ...fractions(
      points.map((p) => {
        return p.y;
      }),
    ),
    ...points.map((p) => {
      return p.size;
    }),
  ];
}

function _relativeCurve(paths: Element[], kind: string): number[] {
  function fractions(values: number[]): number[] {
    const minimum = Math.min(...values);
    const span = Math.max(...values) - minimum;
    return values.map((value) => {
      return span ? (value - minimum) / span : 0;
    });
  }
  // The last coordinate pair of each curve command is a plotted observation.
  const segments =
    (paths[0]?.getAttribute("d") ?? "").match(/[MLC][^MLCZ]+/gi) ?? [];
  const coordinates = segments.map((segment) => {
    return segment.slice(1).trim().split(/[ ,]+/).map(Number).slice(-2);
  });
  const ys = coordinates.map((point) => {
    return point[1]!;
  });
  if (kind === "radar") {
    return [
      ...fractions(
        coordinates.map((point) => {
          return point[0]!;
        }),
      ),
      ...fractions(ys),
    ];
  }
  const axis = paths[0]?.closest("svg")?.querySelector("clipPath rect");
  const top = Number(axis?.getAttribute("y"));
  const height = Number(paths[0]?.getAttribute("height"));
  return ys.map((y) => {
    return (y - top) / height;
  });
}

/** Reads the visible values and categories for a chart or table. */
export async function getGadgetLabels({
  scope,
  table,
}: {
  scope: Locator;
  table: boolean;
}): Promise<string[]> {
  if (table) {
    await expect(scope.getByRole("columnheader").first()).toContainText(
      "Admin2",
    );
    await expect(scope.getByRole("columnheader").last()).toContainText(
      "daily_new_cases",
    );
    await expect(scope.getByRole("gridcell").last()).toHaveText("5");
  }
  const labels = await scope
    .locator(table ? '[role="columnheader"], [role="gridcell"]' : "svg text")
    .allTextContents();
  if (!table) {
    labels.push(
      ...(await scope
        .locator(".recharts-bar-rectangle [aria-label]")
        .evaluateAll((elements) => {
          return elements.map((element) => {
            return element.getAttribute("aria-label") ?? "";
          });
        })),
    );
  }
  return table ? labels : labels.sort();
}

/** Ratios preserve chart values across the editor and dashboard plot sizes. */
export async function getGadgetMarkValues({
  scope,
  type,
}: {
  scope: Locator;
  type: SeededVizConfig["vizType"];
}): Promise<number[]> {
  const selector = {
    line: ".recharts-line-curve",
    area: ".recharts-area-curve",
    scatter: ".recharts-scatter-symbol path",
    bubble: ".recharts-scatter-symbol path",
    radar: ".recharts-radar-polygon path",
    funnel: ".recharts-funnel-trapezoid path",
    plugin: ".recharts-bar-rectangle path",
    bar: "",
    pie: "",
    table: "",
  }[type];
  if (!selector) {
    return [];
  }
  const marks = scope.locator(selector);
  await expect(marks.first()).toBeVisible();
  if (type === "plugin" || type === "funnel") {
    return marks.evaluateAll(_relativeRectangles, type);
  }
  if (type === "scatter" || type === "bubble") {
    return marks.evaluateAll(_relativePoints);
  }
  return marks.evaluateAll(_relativeCurve, type);
}
