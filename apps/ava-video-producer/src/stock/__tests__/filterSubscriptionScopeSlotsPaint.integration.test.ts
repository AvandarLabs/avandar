import assert from "node:assert/strict";
import test from "node:test";
/** Filter Subscription Scope painted spans, 12 faces, legacy role, glyphs. */
import { propEq } from "@avandar/utils";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { ReviewSpineSubscriptionFixtures as fixtures } from "./ReviewSpineSubscriptionFixtures";

const preset = "filter-subscription-scope";

function _getFilterPaint(font: string) {
  const input = stockContracts[preset].defaultInput;
  const source = getChartSource(font);
  const motion = makeVideoMotionFromTokens(
    makeResolvedVideoThemeFromSource(source).semantic.motion,
  );
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
  return { input, source, motion, report };
}

type FilterPaint = ReturnType<typeof _getFilterPaint>;

function _assertEarlyPaint(paint: FilterPaint) {
  const { input, source, report } = paint;
  const earlyMarkup = fixtures.render(preset, input, source, 40);
  assertGeospatialSlotPaint(report.layouts["selectedCategory"], earlyMarkup, {
    x: 64,
    y: 124,
  });
  const earlySubscribedValue = getStockTextLayoutFromSlot({
    ...report.layouts["views.0.totalValue"].slot,
    text: "10 items",
  });
  const earlySubscribedCount = getStockTextLayoutFromSlot({
    ...report.layouts["views.0.totalCount"].slot,
    text: "3 records",
  });
  assert.ok(earlySubscribedValue.ok && earlySubscribedCount.ok);
  assertGeospatialSlotPaint(earlySubscribedValue.value, earlyMarkup);
  assertGeospatialSlotPaint(earlySubscribedCount.value, earlyMarkup);
  assertGeospatialSlotPaint(report.layouts["views.2.totalValue"], earlyMarkup);

  const midExclusionMarkup = fixtures.render(preset, input, source, 120);
  assertGeospatialSlotPaint(earlySubscribedValue.value, midExclusionMarkup);
  assertGeospatialSlotPaint(earlySubscribedCount.value, midExclusionMarkup);
}

function _assertSlidingPaint(paint: FilterPaint) {
  const { input, source, motion, report } = paint;
  const midMarkup = fixtures.render(preset, input, source, 70);
  const midSocketX = Motion.mix({
    t: Motion.ramp({
      frame: 70,
      at: 51,
      dur: motion.scale(39),
      easing: motion.travel.easing,
    }),
    from: 48,
    to: 354,
  });
  assertGeospatialSlotPaint(report.layouts["selectedCategory"], midMarkup, {
    x: midSocketX + 16,
    y: 124,
  });
}

function _assertSettledPaint(paint: FilterPaint) {
  const { input, source, report } = paint;
  const settledMarkup = fixtures.render(preset, input, source, 150);
  Object.keys(report.layouts).forEach((slotId) => {
    assertGeospatialSlotPaint(report.layouts[slotId], settledMarkup);
  });
}

test("filter subscription scope checked paint matches Node preflight across initial, sliding, and settled frames", () => {
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    const paint = _getFilterPaint(font);
    _assertEarlyPaint(paint);
    _assertSlidingPaint(paint);
    _assertSettledPaint(paint);
  });
});

function _getMeasuredSpanInput() {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    records: [
      { id: "a", category: "a\nb", value: 2 },
      { id: "b", category: "  ", value: 5 },
      { id: "c", category: "a\nb", value: 3 },
    ],
    selectedCategory: "a\nb",
  };
}

function _getMeasuredSpanSource(
  font: string,
  weight: "400" | "500" | "600" | "700",
) {
  return getScopedVideoThemeSource({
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
}

function _assertMeasuredSpanPaint(
  font: string,
  weight: "400" | "500" | "600" | "700",
) {
  const input = _getMeasuredSpanInput();
  const source = _getMeasuredSpanSource(font, weight);
  const report = fixtures.report(preset, input, source);
  assert.equal(
    report.ok,
    true,
    `${font}/${weight}:${JSON.stringify(report.issues)}`,
  );
  const socketLayout = report.layouts["selectedCategory"];
  assert.ok(socketLayout.profile === "generic");
  assert.equal(socketLayout.style.font.fontId, font);
  assert.equal(socketLayout.style.font.weight, Number(weight));
  const markup = fixtures.render(preset, input, source, 150);
  assertGeospatialSlotPaint(socketLayout, markup);
  assertGeospatialSlotPaint(report.layouts["views.0.records.0.index"], markup);
  assertGeospatialSlotPaint(
    report.layouts["views.0.records.1.category"],
    markup,
  );
  assert.match(markup, /data-literal-underline=""/);
}

test("filter subscription scope preserves measured spans and literal underlines across all twelve primary face instances", () => {
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    (["400", "500", "600", "700"] as const).forEach((weight) => {
      _assertMeasuredSpanPaint(font, weight);
    });
  });
});

test("filter subscription scope retains large valid Classic data role while generic rejects overflowing literal categories", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    records: [
      { id: "a", category: "CATEGORY-WIDE-1", value: 2 },
      { id: "b", category: "E", value: 5 },
    ],
    selectedCategory: "CATEGORY-WIDE-1",
    views: [
      { id: "one", label: "S", subscribed: true },
      { id: "two", label: "U", subscribed: false },
    ],
    metric: { valueLabel: "V", valueUnit: "u", countUnit: "c" },
    copy: { context: "C", source: "S", result: "R" },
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
                      data: { size: 48, weight: "700", letterSpacing: 0.4 },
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
    genericReport.issues.some(propEq("slotId", "selectedCategory")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /selectedCategory|views\.0\.records\.0\.category/);
});

test("filter subscription scope rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    records: [
      { id: "a", category: "界-west", value: 2 },
      ...base.records.slice(1),
    ],
    selectedCategory: "界-west",
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "selectedCategory" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /selectedCategory/);
});
