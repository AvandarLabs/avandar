import assert from "node:assert/strict";
import test from "node:test";
/** PDF Nearest Label Review painted spans, 12 faces, Classic, and glyphs. */
import { propEq } from "@avandar/utils";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { ReviewPushdownCachePlanFixtures as fixtures } from "./ReviewPushdownCachePlanFixtures";

const preset = "pdf-nearest-label-review";

function _getPdfNearestPaint(font: string) {
  const input = stockContracts[preset].defaultInput;
  const source = getChartSource(font);
  const motion = makeVideoMotionFromTokens(
    makeResolvedVideoThemeFromSource(source).semantic.motion,
  );
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
  return { input, source, motion, report };
}

type PdfNearestPaint = ReturnType<typeof _getPdfNearestPaint>;

function _assertSetupPaint(paint: PdfNearestPaint) {
  const { input, source, report } = paint;
  const setupMarkup = fixtures.render(preset, input, source, 36);
  [
    "copy.context",
    "copy.source",
    "copy.result",
    "figure.text",
    "labels.0.index",
    "labels.0.text",
    "labels.1.index",
    "labels.1.text",
  ].forEach((slotId) => {
    assertGeospatialSlotPaint(report.layouts[slotId], setupMarkup);
  });
}

function _assertMidPaint(paint: PdfNearestPaint) {
  const { input, source, motion, report } = paint;
  const midFrame = 114;
  const midMarkup = fixtures.render(preset, input, source, midFrame);
  const progress = Motion.ramp({
    frame: midFrame,
    at: 96,
    dur: motion.scale(43),
    easing: motion.travel.easing,
  });
  const midX = Motion.mix({ t: progress, from: 588, to: 540 });
  assertGeospatialSlotPaint(report.layouts["extraction.label"], midMarkup, {
    x: midX + 12,
    y: 464,
  });
  assertGeospatialSlotPaint(report.layouts["extraction.figure"], midMarkup, {
    x: midX + 12,
    y: 507,
  });
  assertGeospatialSlotPaint(
    report.layouts["extraction.coordinates"],
    midMarkup,
    { x: midX + 12, y: 532 },
  );
}

function _assertSettledPaint(paint: PdfNearestPaint) {
  const { input, source, report } = paint;
  const settledMarkup = fixtures.render(preset, input, source, 150);
  Object.keys(report.layouts).forEach((slotId) => {
    assertGeospatialSlotPaint(report.layouts[slotId], settledMarkup);
  });
}

test("pdf nearest label review checked paint matches Node preflight across setup, sliding, and settled frames", () => {
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const paint = _getPdfNearestPaint(font);
    _assertSetupPaint(paint);
    _assertMidPaint(paint);
    _assertSettledPaint(paint);
  });
});

test("pdf nearest label review preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    figure: { ...base.figure, text: " 24\t" },
  };
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    ([400, 500, 600, 700] as const).forEach((weight) => {
      const source = getScopedVideoThemeSource({
        outer: getChartSource(font, 1.5),
        inner: {
          patches: [
            {
              other: {
                video: {
                  semantic: {
                    text: {
                      graphic: {
                        data: {
                          weight,
                          letterSpacing: 0.04,
                          transform: "uppercase",
                          numeric: "tabular-nums",
                        },
                      },
                    },
                  },
                },
              },
            },
          ],
        },
      });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const figureLayout = report.layouts["figure.text"];
      assert.ok(figureLayout.profile === "generic");
      assert.equal(figureLayout.style.font.fontId, font);
      assert.equal(figureLayout.style.font.weight, weight);
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(figureLayout, markup);
      assertGeospatialSlotPaint(report.layouts["extraction.figure"], markup);
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("pdf nearest label review retains large valid Classic data role while generic rejects overflowing literal figure", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    figure: { ...base.figure, text: "WWWWWWWWWWWW" },
    showDistanceValues: false,
  };
  const largeRole = (font: string) => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: {
                      data: { size: 48, weight: 700, letterSpacing: 0.4 },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    });
  };
  assert.equal(fixtures.report(preset, input, largeRole("arial")).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, largeRole("arial"), 150);
  });
  const genericReport = fixtures.report(preset, input, largeRole("inter"));
  assert.equal(genericReport.ok, false);
  assert.ok(
    genericReport.issues.some(propEq("slotId", "extraction.figure")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /extraction\.figure|figure\.text/);
});

test("pdf nearest label review rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    figure: { ...base.figure, text: "界" },
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "figure.text" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /figure\.text/);
});
