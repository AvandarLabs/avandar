import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registerStockPresetAssertions } from "../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { StockGraphic } from "../../../stock/StockGraphic/StockGraphic";
import { getRenderedTextFitReport } from "../../../stock/textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { ConvoyRouteDetour } from "./ConvoyRouteDetour";
import { convoyRouteDetourContract } from "./ConvoyRouteDetour.contract";
import {
  changedInput,
  DEFAULT_INPUT,
  MINIMUM_INPUT,
  fixtures,
  invalidInputs,
} from "./ConvoyRouteDetour.fixtures";
import { inputSchema, type Input } from "./ConvoyRouteDetour.schema";

function _render({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): string {
  return renderToStaticMarkup(
    createElement(ConvoyRouteDetour, {
      frame,
      input,
      accent: "#9fefca",
      id: "test",
    }),
  );
}

test("changed convoy hold frame retains the cargo-bike vehicle and bridge-closure obstruction", () => {
  assert.match(
    _render({ frame: 150, input: changedInput }),
    /data-vehicle="cargo-bike"/,
  );
  assert.match(
    _render({ frame: 150, input: changedInput }),
    /data-obstruction="bridge-closure"/,
  );
});

function _getVisibleTexts({ input }: Readonly<{ input: Input }>): string[] {
  return [
    input.scenarioCaption,
    ...Object.values(input.locations),
    input.obstruction.label,
    ...(input.showRouteLabels ? input.routes.map(prop("label")) : []),
  ];
}

const EXCLUDED_TEXT_FIELDS: string[] = ["id", "role", "kind", "vehicle"];

registerStockPresetAssertions({
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: convoyRouteDetourContract,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
});

registerStockTextLayoutAssertions({
  inputSchema,
  fixtures,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
});

function _getVehiclePoint(markup: string) {
  const match = markup.match(
    /data-vehicle="[^"]+"[^>]*transform="translate\(([^ ]+) ([^)]+)\)"/,
  );
  assert.ok(match);
  return {
    x: (Number(match[1]) - 80) / 800,
    y: (Number(match[2]) - 180) / 280,
  };
}

function _distanceToSegment({
  point,
  from,
  to,
}: {
  point: { x: number; y: number };
  from: { x: number; y: number };
  to: { x: number; y: number };
}) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = dx * dx + dy * dy;
  const fraction =
    length === 0
      ? 0
      : Math.max(
          0,
          Math.min(
            1,
            ((point.x - from.x) * dx + (point.y - from.y) * dy) / length,
          ),
        );
  return Math.hypot(
    point.x - from.x - fraction * dx,
    point.y - from.y - fraction * dy,
  );
}

test("the actual vehicle follows authored edges and never occupies the closed interior", () => {
  fixtures.forEach(({ input }) => {
    const blocked = input.routes.find(({ role }) => {
      return role === "blocked";
    })!.points;
    const detour = input.routes.find(({ role }) => {
      return role === "detour";
    })!.points;
    const start = blocked[input.obstruction.segmentIndex];
    const end = blocked[input.obstruction.segmentIndex + 1];
    Array.from({ length: 180 }, (_, index) => {
      return index * 1;
    }).forEach((frame) => {
      const point = _getVehiclePoint(_render({ frame: frame, input: input }));
      const route = frame >= 86 ? detour : blocked;
      assert.ok(
        route.slice(1).some((to, index) => {
          return _distanceToSegment({ point, from: route[index], to }) < 1e-9;
        }),
      );
      const isEndpoint =
        Math.hypot(point.x - start.x, point.y - start.y) < 1e-9 ||
        Math.hypot(point.x - end.x, point.y - end.y) < 1e-9;
      assert.ok(
        isEndpoint ||
          _distanceToSegment({ point, from: start, to: end }) > 1e-9,
        `closed interior at ${frame}`,
      );
    });
    const arrived = _getVehiclePoint(_render({ frame: 150, input: input }));
    assert.ok(
      Math.hypot(arrived.x - detour.at(-1)!.x, arrived.y - detour.at(-1)!.y) <
        1e-9,
    );
    assert.deepEqual(
      _getVehiclePoint(_render({ frame: 54, input: input })),
      _getVehiclePoint(_render({ frame: 67, input: input })),
    );
  });
});

test("crossings and positive-length overlap are rejected while shared endpoints and degenerate routes remain accepted", () => {
  const crossing = {
    ...DEFAULT_INPUT,
    routes: DEFAULT_INPUT.routes.map((route) => {
      return {
        ...route,
        points: [...DEFAULT_INPUT.routes[0].points],
      };
    }),
  };
  assert.equal(inputSchema.safeParse(crossing).success, false);
  assert.equal(
    inputSchema.safeParse({ ...DEFAULT_INPUT, routes: [] }).success,
    false,
  );
  const crossingDetour = {
    ...DEFAULT_INPUT,
    routes: [
      DEFAULT_INPUT.routes[0],
      {
        ...DEFAULT_INPUT.routes[1],
        points: [
          ...DEFAULT_INPUT.routes[1].points.slice(0, 2),
          { x: 0.5, y: 0.7 },
          { x: 0.5, y: 0.3 },
          { x: 0.9, y: 0.5 },
        ],
      },
    ],
  };
  assert.equal(inputSchema.safeParse(crossingDetour).success, false);
  assert.equal(inputSchema.safeParse(MINIMUM_INPUT).success, true);
  assert.equal(
    inputSchema.safeParse(
      fixtures.find(propEq("id", "stationary-closure"))!.input,
    ).success,
    true,
  );
});

test("vehicle silhouette pivots along the authored detour instead of remaining horizontal", () => {
  const markup = _render({ frame: 92, input: DEFAULT_INPUT });
  const vehicle = markup.slice(markup.indexOf('data-vehicle="truck"'));
  const body = vehicle.match(/<path d="M([^ ]+) ([^ ]+) L([^ ]+) ([^ ]+)/);
  assert.ok(body);
  assert.ok(Math.abs(Number(body[2]) - Number(body[4])) > 1);
});

test("route shape bounds reject malformed points and out-of-range coordinates", () => {
  [
    { ...DEFAULT_INPUT, routes: DEFAULT_INPUT.routes.slice(0, 1) },
    {
      ...DEFAULT_INPUT,
      routes: DEFAULT_INPUT.routes.map((route) => {
        return {
          ...route,
          points: route.points.slice(0, 3),
        };
      }),
    },
    {
      ...DEFAULT_INPUT,
      routes: DEFAULT_INPUT.routes.map((route) => {
        return {
          ...route,
          points: route.points.map((point) => {
            return { ...point, x: 0.95 };
          }),
        };
      }),
    },
    {
      ...DEFAULT_INPUT,
      locations: { ...DEFAULT_INPUT.locations, extra: true },
    },
  ].forEach((input) => {
    return assert.equal(inputSchema.safeParse(input).success, false);
  });
});

function _getClassicConvoySource(lineHeight: number) {
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
  });
  return getScopedVideoThemeSource({
    outer: VideoThemeSnapshots.toSource({ snapshot, overrideIds: [] }),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    data: { lineHeight },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
}

test("Classic convoy routes accept the last canvas baseline and reject the next pixel", () => {
  const routes = DEFAULT_INPUT.routes.map((route, index) => {
    return index === 0 ? { ...route, label: "W".repeat(24) } : route;
  });
  const request = {
    preset: "convoy-route-detour",
    input: { ...DEFAULT_INPUT, routes, showRouteLabels: true },
  } as const;
  [
    { baseline: 600, fits: true },
    { baseline: 601, fits: false },
  ].forEach(({ baseline, fits }) => {
    const lineHeight = (baseline - 505) / 14;
    const outerSource = _getClassicConvoySource(lineHeight);
    const report = getRenderedTextFitReport({
      request,
      outerSource,
      frames: [150],
    });
    const render = () => {
      return renderToStaticMarkup(
        createElement(VideoThemeProvider, {
          source: outerSource,
          element: "none",
          children: createElement(StockGraphic, { ...request, frame: 150 }),
        }),
      );
    };
    assert.equal(report.ok, fits);
    if (fits) {
      assert.match(render(), /<tspan x="350" dy="95">W/u);
    } else {
      assert.ok(
        report.issues.some(({ slotId, reason }) => {
          return slotId === "routes.0.label" && reason === "height-overflow";
        }),
      );
      assert.throws(render, /routes\.0\.label.*height-overflow/u);
    }
  });
});

test("Classic Convoy admits any ordinal size and paints what has room", () => {
  const request = { preset: "convoy-route-detour" } as const;
  const theme = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "classic",
    patches: [
      {
        other: {
          video: {
            semantic: { text: { graphic: { value: { size: "2000" } } } },
          },
        },
      },
    ],
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [request.preset],
  });
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(StockGraphic, { ...request, frame: 150 }),
    }),
  );
  assert.match(
    markup,
    /<text x="640" y="95"[^>]*font-size="20\.5\d*">3<\/text>/u,
  );
  assert.match(
    markup,
    /<text x="800" y="364"[^>]*font-size="20\.5\d*" text-anchor="middle">3<\/text>/u,
  );
  const report = getStockRequestTextFitReport({ request, theme });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
});
