import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getSvgAttributeMatchesFromMarkup } from "../../../../../tests/helpers/getSvgAttributeMatchesFromMarkup/getSvgAttributeMatchesFromMarkup";
import { registerStockDefaultTextAssertions } from "../../../../../tests/helpers/registerStockDefaultTextAssertions";
import { registerStockPresetAssertions } from "../../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../../tests/helpers/SvgAttributes";
import { SvgPaintAssertions } from "../../../../../tests/helpers/SvgPaintAssertions/SvgPaintAssertions";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { geometryDetailBudgetContract as contract } from "../GeometryDetailBudget.contract";
import {
  DEFAULT_INPUT,
  CHANGED_INPUT,
  fixtures,
  INVALID_INPUTS,
} from "../GeometryDetailBudget.fixtures";
import { inputSchema } from "../GeometryDetailBudget.schema";
import {
  _render,
  _getVisibleTexts,
  EXCLUSIONS,
} from "./GeometryDetailBudgetTestHelpers";
import type {
  VideoThemePatch,
  VideoThemeSource,
} from "../../../../videoTheme/videoTheme.types";
import type { StockRequest } from "../../../contracts/StockContract.types";

function _assertActiveSegmentAdvances(): void {
  assert.notEqual(
    getSvgAttributeMatchesFromMarkup({
      markup: _render({ frame: 53 }),
      attribute: "data-active-segment",
    }).values[0],
    getSvgAttributeMatchesFromMarkup({
      markup: _render({ frame: 102 }),
      attribute: "data-active-segment",
    }).values[0],
  );
}

registerStockPresetAssertions({
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  contract,
  invalidInputs: INVALID_INPUTS,
  render: _render,
  excludedTextFields: EXCLUSIONS,
  getVisibleTexts: _getVisibleTexts,
});

registerStockDefaultTextAssertions({
  contract,
  expectedTextPaths: [
    ["labels", "original"],
    ["labels", "simplified"],
    ["labels", "kept"],
    ["labels", "removed"],
    ["labels", "unit"],
    ["copy", "context"],
    ["copy", "before"],
    ["copy", "after"],
  ],
  suppliedInputs: fixtures.map(prop("input")),
});

registerStockTextLayoutAssertions({
  inputSchema,
  fixtures,
  render: _render,
  excludedTextFields: EXCLUSIONS,
  getVisibleTexts: _getVisibleTexts,
});

test("default keeps fixed endpoints and qualifying vertices while removed deviation stays within tolerance", () => {
  const markup = _render({ frame: 150 });
  assert.deepEqual(
    getSvgAttributeMatchesFromMarkup({
      markup: markup,
      attribute: "data-kept-index",
    }).values,
    ["0", "2", "3", "4", "5"],
  );
  const retained = getSvgAttributeMatchesFromMarkup({
    markup: markup,
    attribute: "data-kept-index",
  }).tags;
  assert.equal(
    SvgAttributes.getNumberFromMarkup({ attributes: retained[0], name: "cx" }),
    60 + 10 * 3.6,
  );
  assert.equal(
    SvgAttributes.getNumberFromMarkup({ attributes: retained[0], name: "cy" }),
    160 + 50 * 3.6,
  );
  assert.equal(
    getSvgAttributeMatchesFromMarkup({
      markup: markup,
      attribute: "data-removed-index",
    }).tags.length,
    1,
  );
  assert.ok(
    SvgAttributes.getNumberFromMarkup({
      attributes: getSvgAttributeMatchesFromMarkup({
        markup: markup,
        attribute: "data-removed-index",
      }).tags[0],
      name: "data-distance",
    }) <= 6,
  );
  assert.match(markup, /data-kept-count="5"/);
  assert.match(markup, /data-removed-count="1"/);
});

test("zero tolerance drops collinear points and exact-tolerance deviations while retaining noncollinear points", () => {
  const collinear = {
    ...DEFAULT_INPUT,
    vertices: [
      [5, 5],
      [50, 50],
      [95, 95],
    ] as Array<[number, number]>,
    tolerance: 0,
  };
  assert.deepEqual(
    getSvgAttributeMatchesFromMarkup({
      markup: _render({ frame: 150, input: collinear }),
      attribute: "data-kept-index",
    }).values,
    ["0", "2"],
  );
  const exact = {
    ...DEFAULT_INPUT,
    vertices: [
      [10, 10],
      [50, 16],
      [90, 10],
    ] as Array<[number, number]>,
    tolerance: 6,
  };
  assert.deepEqual(
    getSvgAttributeMatchesFromMarkup({
      markup: _render({ frame: 150, input: exact }),
      attribute: "data-kept-index",
    }).values,
    ["0", "2"],
  );
  assert.deepEqual(
    getSvgAttributeMatchesFromMarkup({
      markup: _render({ frame: 150, input: { ...exact, tolerance: 0 } }),
      attribute: "data-kept-index",
    }).values,
    ["0", "1", "2"],
  );
});

test("finite-segment distance protects backtracking vertices and equal-distance ties choose earliest index", () => {
  const backtrack = {
    ...DEFAULT_INPUT,
    vertices: [
      [20, 50],
      [5, 50],
      [80, 50],
    ] as Array<[number, number]>,
    tolerance: 0,
  };
  assert.deepEqual(
    getSvgAttributeMatchesFromMarkup({
      markup: _render({ frame: 150, input: backtrack }),
      attribute: "data-kept-index",
    }).values,
    ["0", "1", "2"],
  );
  const tied = {
    ...DEFAULT_INPUT,
    vertices: [
      [10, 10],
      [30, 20],
      [60, 20],
      [90, 10],
    ] as Array<[number, number]>,
    tolerance: 1,
  };
  assert.equal(
    getSvgAttributeMatchesFromMarkup({
      markup: _render({ frame: 53, input: tied }),
      attribute: "data-farthest-index",
    }).values[0],
    "1",
  );
  assert.equal(
    _render({ frame: 80, input: tied }),
    _render({ frame: 80, input: tied }),
  );
});

test("recursive chords and deviation guides use actual evaluated segment endpoints during the split phase", () => {
  const setup = _render({ frame: 39.75 });
  assert.equal(
    getSvgAttributeMatchesFromMarkup({
      markup: setup,
      attribute: "data-recursion-chord",
    }).tags.length,
    0,
  );
  const active = getSvgAttributeMatchesFromMarkup({
    markup: _render({ frame: 53 }),
    attribute: "data-recursion-chord",
  }).tags[0];
  assert.equal(
    SvgAttributes.getNumberFromMarkup({ attributes: active, name: "x1" }),
    60 + 10 * 3.6,
  );
  assert.equal(
    SvgAttributes.getNumberFromMarkup({ attributes: active, name: "x2" }),
    60 + 90 * 3.6,
  );
  assert.equal(
    SvgAttributes.getNumberFromMarkup({
      attributes: active,
      name: "data-farthest-index",
    }),
    3,
  );
  _assertActiveSegmentAdvances();
  assert.equal(
    getSvgAttributeMatchesFromMarkup({
      markup: _render({ frame: 150, input: CHANGED_INPUT }),
      attribute: "data-removed-index",
    }).tags.length,
    0,
  );
  assert.equal(
    getSvgAttributeMatchesFromMarkup({
      markup: _render({ frame: 150, input: fixtures[2].input }),
      attribute: "data-source-vertex",
    }).tags.length,
    8,
  );
});

test("full precision tolerance remains complete beside dense recursive event data", () => {
  assert.doesNotThrow(() => {
    return _render({
      frame: 80,
      input: { ...fixtures[2].input, tolerance: 0.0000010000000000000002 },
    });
  });
});

test("complete authored captions remain clear of other captions and opaque foreground rectangles", () => {
  fixtures.forEach(({ input }) => {
    [40, 61, 83, 105, 121, 129, 150].forEach((frame) => {
      const paint = SvgPaintAssertions.getVisiblePaintEnvelopesFromMarkup(
        _render({ frame: frame, input: input }),
      );
      SvgPaintAssertions.assertPaintClearance({
        texts: paint.filter((item) => {
          return item.kind === "text" && item.ariaLabel !== undefined;
        }),
        rectangles: paint.filter((item) => {
          return (
            item.kind === "rect" &&
            item.fill !== "none" &&
            item.opacity * item.fillOpacity > 0.9
          );
        }),
      });
    });
  });
});

test("resolved recursive trace remains present across the final split and highlight handoff", () => {
  const expected = [0, 2, 3, 4, 5]
    .map((index, position) => {
      return `${position ? "L" : "M"}${60 + DEFAULT_INPUT.vertices[index][0] * 3.6} ${160 + DEFAULT_INPUT.vertices[index][1] * 3.6}`;
    })
    .join(" ");
  const trace = getSvgAttributeMatchesFromMarkup({
    markup: _render({ frame: 129 }),
    attribute: "data-recursive-trace",
  }).tags[0];
  assert.ok(trace);
  assert.equal(trace.match(/ d="([^"]+)"/)![1], expected);
  assert.ok(
    getSvgAttributeMatchesFromMarkup({
      markup: _render({ frame: 128 }),
      attribute: "data-recursive-trace",
    }).tags[0],
  );
});

test("Classic geometry detail preflight admits unbounded native counts", () => {
  const request = { preset: "geometry-detail-budget" } as const;
  const outerSource = _withThemePatch({
    themeId: "classic",
    patch: {
      other: {
        video: {
          semantic: { text: { graphic: { question: { size: "1650px" } } } },
        },
      },
    },
  });
  assert.match(
    _drawStock({ request, source: outerSource, frame: 150 }),
    /data-kept-count="5"[^>]*font-size="1650"/u,
  );
  const report = getRenderedTextFitReport({ request, outerSource });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.equal(report.layouts["vertices.kept"]?.slot.role.fontId, "arial");
});

test("geometry detail measures every overshooting integer count", () => {
  const request = { preset: "geometry-detail-budget" } as const;
  const outerSource = _withThemePatch({
    themeId: "figtree-studio",
    patch: {
      other: {
        video: {
          semantic: {
            motion: {
              easingProfile: "authored",
              reveal: { easing: [0.3, -1, 0.6, 2] },
            },
          },
        },
      },
    },
  });
  const report = getRenderedTextFitReport({ request, outerSource });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.deepEqual(report.layouts["vertices.kept"]?.slot.envelopeTexts, [
    "-5",
    "-4",
    "-3",
    "-2",
    "-1",
    "0",
    "1",
    "2",
    "3",
    "4",
    "5",
    "6",
    "7",
    "8",
    "9",
    "10",
  ]);
});

function _withThemePatch({
  themeId,
  patch,
}: Readonly<{
  themeId: "classic" | "figtree-studio";
  patch: VideoThemePatch;
}>) {
  const snapshot = VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
  });
  return getScopedVideoThemeSource({
    outer: VideoThemeSnapshots.toSource({ snapshot, overrideIds: [] }),
    inner: { patches: [patch] },
  });
}

function _drawStock({
  request,
  source,
  frame,
}: Readonly<{
  request: StockRequest;
  source: VideoThemeSource;
  frame: number;
}>): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(StockGraphic, { ...request, frame }),
    }),
  );
}
