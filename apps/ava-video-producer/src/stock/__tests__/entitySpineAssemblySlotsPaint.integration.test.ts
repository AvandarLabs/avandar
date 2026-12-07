import assert from "node:assert/strict";
import test from "node:test";
/** Entity Spine Assembly painted spans, 12 faces, legacy role, glyphs. */
import { propEq } from "@avandar/utils";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getSpineContributionFromFrame } from "../presets/EntitySpineAssembly/getSpineContributionFromFrame";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { ReviewSpineSubscriptionFixtures as fixtures } from "./ReviewSpineSubscriptionFixtures";

const preset = "entity-spine-assembly";

function _getSpinePaint(font: string) {
  const input = stockContracts[preset].defaultInput;
  const source = getChartSource(font);
  const motion = makeVideoMotionFromTokens(
    makeResolvedVideoThemeFromSource(source).semantic.motion,
  );
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
  return { input, source, motion, report };
}

function _assertSetupPaint(font: string) {
  const { input, source, motion, report } = _getSpinePaint(font);
  const earlyMarkup = fixtures.render(preset, input, source, 30);
  assertGeospatialSlotPaint(report.layouts["copy.before"], earlyMarkup);
  assertGeospatialSlotPaint(report.layouts["observations.0.id"], earlyMarkup);
  assertGeospatialSlotPaint(
    report.layouts["observations.0.value"],
    earlyMarkup,
  );
  const row0EarlyX = Motion.mix({
    t: Motion.ramp({
      frame: 30,
      at: 13,
      dur: motion.scale(35),
      easing: motion.travel.easing,
    }),
    from: 495,
    to: 460,
  });
  assertGeospatialSlotPaint(report.layouts["entities.0.label"], earlyMarkup, {
    x: row0EarlyX + 15,
    y: 138,
  });
  assertGeospatialSlotPaint(report.layouts["entities.0.id"], earlyMarkup, {
    x: row0EarlyX + 15,
    y: 195,
  });
}

function _assertStackPaint(font: string) {
  const { input, source, report } = _getSpinePaint(font);
  const stackMarkup = fixtures.render(preset, input, source, 82);
  assertGeospatialSlotPaint(report.layouts["groups.0.entityId"], stackMarkup);
  assertGeospatialSlotPaint(report.layouts["groups.1.entityId"], stackMarkup);
  assertGeospatialSlotPaint(
    report.layouts["contributions.0.value"],
    stackMarkup,
  );
  assertGeospatialSlotPaint(
    report.layouts["contributions.1.value"],
    stackMarkup,
  );
}

function _assertTravelPaint(font: string) {
  const { input, source, motion, report } = _getSpinePaint(font);
  const travelMarkup = fixtures.render(preset, input, source, 120);
  const sum0Contribution = getSpineContributionFromFrame({
    input,
    observation: input.observations[0],
    index: 0,
    frame: 120,
    motion,
  });
  const sum0X = Motion.mix({
    t: Motion.ramp({
      frame: 120,
      at: 115,
      dur: 13,
      easing: motion.travel.easing,
    }),
    from: 235,
    to: 690,
  });
  const sum0Y =
    Motion.mix({
      t: Motion.ramp({
        frame: 120,
        at: 106,
        dur: 9,
        easing: motion.travel.easing,
      }),
      from: sum0Contribution.groupStart + 36,
      to: 216,
    }) +
    (138 - 216) *
      Motion.ramp({
        frame: 120,
        at: 128,
        dur: 11,
        easing: motion.travel.easing,
      });
  assertGeospatialSlotPaint(report.layouts["sums.0.value"], travelMarkup, {
    x: sum0X,
    y: sum0Y,
  });
}

function _assertSettledPaint(font: string) {
  const { input, source, report } = _getSpinePaint(font);
  const settledMarkup = fixtures.render(preset, input, source, 150);
  [
    "copy.context",
    "copy.after",
    "field.label",
    "field.unit",
    "observations.0.id",
    "observations.0.entityId",
    "observations.0.value",
    "entities.0.label",
    "entities.0.id",
    "entities.0.result",
    "entities.2.result",
  ].forEach((slotId) => {
    assertGeospatialSlotPaint(report.layouts[slotId], settledMarkup);
  });
}

test("entity spine assembly checked paint matches Node preflight across setup, stack, sum travel, and settled frames", () => {
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    _assertSetupPaint(font);
    _assertStackPaint(font);
    _assertTravelPaint(font);
    _assertSettledPaint(font);
  });
});

test("entity spine assembly preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    observations: [
      { id: "a\nb", entityId: "a", value: 2 },
      { id: "  ", entityId: "a", value: 3 },
      base.observations[2],
    ],
  };
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    (["400", "500", "600", "700"] as const).forEach((weight) => {
      const source = GeneralFitTextFixtures.source(font, weight, 0.04);
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      const literalLayout = report.layouts["observations.0.id"];
      assert.ok(literalLayout.profile === "generic");
      assert.equal(literalLayout.style.font.fontId, font);
      assert.equal(literalLayout.style.font.weight, Number(weight));
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(literalLayout, markup);
      assertGeospatialSlotPaint(report.layouts["observations.1.id"], markup);
      assertGeospatialSlotPaint(report.layouts["entities.0.id"], markup);
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("entity spine assembly retains large valid Classic data role while generic rejects overflowing literal IDs", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    entities: [
      { id: "ENT-OVERFL", label: "A" },
      { id: "b", label: "B" },
    ],
    observations: [{ id: "OBS-OVERFLOW", entityId: "ENT-OVERFL", value: 1 }],
    field: { label: "F", unit: "u", missingLabel: "M" },
    copy: { context: "C", before: "B", after: "A" },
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
    genericReport.issues.some(propEq("slotId", "observations.0.id")),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /observations\.0\.id|entities\.0\.id/);
});

test("entity spine assembly rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    observations: [
      { id: "界-1", entityId: "a", value: 2 },
      ...base.observations.slice(1),
    ],
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "observations.0.id" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /observations\.0\.id/);
});
