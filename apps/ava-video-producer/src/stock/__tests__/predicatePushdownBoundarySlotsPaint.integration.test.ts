import assert from "node:assert/strict";
import test from "node:test";
/** Predicate Pushdown Boundary painted spans, 12 faces, Classic, and glyphs. */
import { propEq } from "@avandar/utils";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { ReviewPushdownCachePlanFixtures as fixtures } from "./ReviewPushdownCachePlanFixtures";

const preset = "predicate-pushdown-boundary";

function _getPredicatePaint(font: string) {
  const input = stockContracts[preset].defaultInput;
  const source = getChartSource(font);
  const motion = makeVideoMotionFromTokens(
    makeResolvedVideoThemeFromSource(source).semantic.motion,
  );
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
  return { input, source, motion, report };
}

type PredicatePaint = ReturnType<typeof _getPredicatePaint>;

function _assertPredicateFramePaint(paint: PredicatePaint) {
  const { input, source, motion, report } = paint;
  const predicateFrame = 24;
  const predicateMarkup = fixtures.render(
    preset,
    input,
    source,
    predicateFrame,
  );
  const predicateX = Motion.mix({
    t: Motion.ramp({
      frame: predicateFrame,
      at: 13,
      dur: motion.scale(37),
      easing: motion.travel.easing,
    }),
    from: 300,
    to: 64,
  });
  assertGeospatialSlotPaint(
    report.layouts["predicate.label"],
    predicateMarkup,
    {
      x: predicateX,
      y: 109,
    },
  );
  assertGeospatialSlotPaint(report.layouts["predicate.unit"], predicateMarkup, {
    x: predicateX + 174,
    y: 139,
  });
}

function _assertTransferFramePaint(paint: PredicatePaint) {
  const { input, source, motion, report } = paint;
  const transferFrame = 110;
  const transferMarkup = fixtures.render(preset, input, source, transferFrame);
  const travelX = Motion.mix({
    t: Motion.ramp({
      frame: transferFrame,
      at: 96,
      dur: motion.scale(28),
      easing: motion.travel.easing,
    }),
    from: 64,
    to: 580,
  });
  assertGeospatialSlotPaint(
    report.layouts["transferRows.0.id"],
    transferMarkup,
    {
      x: travelX,
      y: 246 + 1 * 32 - 5,
    },
  );
  assertGeospatialSlotPaint(
    report.layouts["transferRows.0.value"],
    transferMarkup,
    { x: travelX, y: 246 + 1 * 32 + 10 },
  );
}

function _assertSettledPaint(paint: PredicatePaint) {
  const { input, source, report } = paint;
  const settledMarkup = fixtures.render(preset, input, source, 150);
  Object.keys(report.layouts).forEach((slotId) => {
    assertGeospatialSlotPaint(report.layouts[slotId], settledMarkup);
  });
}

test("predicate pushdown boundary checked paint matches Node preflight across predicate travel, transfer travel, and settled frames", () => {
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const paint = _getPredicatePaint(font);
    _assertPredicateFramePaint(paint);
    _assertTransferFramePaint(paint);
    _assertSettledPaint(paint);
  });
});

test("predicate pushdown boundary preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    rows: [
      { id: " a\t", value: 7 },
      { id: "b ", value: 2 },
    ],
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
      const idLayout = report.layouts["sourceRows.0.id"];
      assert.ok(idLayout.profile === "generic");
      assert.equal(idLayout.style.font.fontId, font);
      assert.equal(idLayout.style.font.weight, weight);
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(idLayout, markup);
      assertGeospatialSlotPaint(report.layouts["transferRows.0.id"], markup);
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("predicate pushdown boundary retains large valid Classic data role while generic rejects overflowing literal row IDs", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    rows: [
      { id: "WWWWWWWWWWWW", value: 7 },
      { id: "b", value: 2 },
    ],
    showTotals: false,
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
                      data: { size: 32, weight: 700, letterSpacing: 0.3 },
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
    genericReport.issues.some(propEq("slotId", "sourceRows.0.id")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /sourceRows\.0\.id|transferRows\.0\.id/);
});

test("predicate pushdown boundary rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    rows: [
      { id: "界", value: 7 },
      { id: "b", value: 2 },
    ],
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "sourceRows.0.id" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /sourceRows\.0\.id|transferRows\.0\.id/);
});
