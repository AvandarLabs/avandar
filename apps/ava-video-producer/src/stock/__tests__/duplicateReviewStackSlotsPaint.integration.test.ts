import assert from "node:assert/strict";
import test from "node:test";
/** Duplicate Review Stack painted spans, 12 faces, legacy role, glyphs. */
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getDuplicateCardLayoutFromGroupAndFrame } from "../presets/DuplicateReviewStack/getDuplicateCardLayoutFromGroupAndFrame";
import { getDuplicateGroupLayoutFromGroupAndFrame } from "../presets/DuplicateReviewStack/getDuplicateGroupLayoutFromGroupAndFrame";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralFitTextFixtures } from "./GeneralFitTextFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { ReviewSpineSubscriptionFixtures as fixtures } from "./ReviewSpineSubscriptionFixtures";

const preset = "duplicate-review-stack";

function _assertStackViewPaint(font: string) {
  const input = stockContracts[preset].defaultInput;
  const source = getChartSource(font);
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, true, `${font}:${JSON.stringify(report.issues)}`);
  const settled = fixtures.render(preset, input, source, 150);
  Object.keys(report.layouts).forEach((slotId) => {
    assertGeospatialSlotPaint(report.layouts[slotId], settled);
  });
}

function _getPairPaint(font: string) {
  const input = stockContracts[preset].fixtures[3].input;
  const source = getChartSource(font);
  const motion = makeVideoMotionFromTokens(
    makeResolvedVideoThemeFromSource(source).semantic.motion,
  );
  const report = fixtures.report(preset, input, source);
  assert.equal(
    report.ok,
    true,
    `${font}/pair:${JSON.stringify(report.issues)}`,
  );
  return { input, source, motion, report };
}

function _assertPairMidPaint(font: string) {
  const { input, source, motion, report } = _getPairPaint(font);
  const pairMid = fixtures.render(preset, input, source, 85);
  const midGroup = getDuplicateGroupLayoutFromGroupAndFrame({
    frame: 85,
    input,
    group: input.groups[0],
    groupIndex: 0,
    motion,
  });
  const midCard = getDuplicateCardLayoutFromGroupAndFrame({
    frame: 85,
    input,
    group: input.groups[0],
    groupIndex: 0,
    record: input.groups[0].records[1],
    index: 1,
    motion,
  });
  assertGeospatialSlotPaint(report.layouts["groups.0.label"], pairMid, {
    x: midGroup.x,
    y: midGroup.y - 50,
  });
  assertGeospatialSlotPaint(
    report.layouts["groups.0.records.1.label"],
    pairMid,
    { x: midCard.x + 4, y: midCard.y + 18 },
  );
  assertGeospatialSlotPaint(
    report.layouts["groups.0.records.1.comparisonValue"],
    pairMid,
    { x: midCard.x + 3, y: midCard.y + 76 },
  );
}

function _assertPairSettledPaint(font: string) {
  const { input, source, report } = _getPairPaint(font);
  const pairSettled = fixtures.render(preset, input, source, 150);
  Object.keys(report.layouts).forEach((slotId) => {
    assertGeospatialSlotPaint(report.layouts[slotId], pairSettled);
  });
}

test("duplicate review stack checked paint matches Node preflight across initial, folding, and settled frames in stack and pair views", () => {
  (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
    _assertStackViewPaint(font);
    _assertPairMidPaint(font);
    _assertPairSettledPaint(font);
  });
});

test("duplicate review stack preserves measured spans and literal underlines across all twelve primary face instances", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    groups: [
      {
        ...base.groups[0],
        records: [
          { id: "A1", label: "Paper stock", comparisonValue: "a\nb" },
          { id: "A2", label: "Paper register", comparisonValue: "  " },
        ],
      },
      base.groups[1],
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
      const literalLayout =
        report.layouts["groups.0.records.0.comparisonValue"];
      assert.ok(literalLayout.profile === "generic");
      assert.equal(literalLayout.style.font.fontId, font);
      assert.equal(literalLayout.style.font.weight, Number(weight));
      const markup = fixtures.render(preset, input, source, 150);
      assertGeospatialSlotPaint(literalLayout, markup);
      assertGeospatialSlotPaint(
        report.layouts["groups.0.records.1.comparisonValue"],
        markup,
      );
      assertGeospatialSlotPaint(
        report.layouts["groups.0.records.0.id"],
        markup,
      );
      assert.match(markup, /data-literal-underline=""/);
    });
  });
});

test("duplicate review stack retains large valid Classic data role while generic rejects overflowing literal values", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    title: "X",
    comparisonFieldLabel: "C",
    groups: [
      {
        id: "g0",
        label: "G",
        records: [
          { id: "A", label: "L", comparisonValue: "VALUE-OVERFLOW-TEST-1" },
          { id: "B", label: "M", comparisonValue: "V" },
        ],
        retainedId: "A",
      },
    ],
    labels: { retained: "R", unresolved: "U", alternatives: "A" },
    showRecordIds: false,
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
    genericReport.issues.some(
      propEq("slotId", "groups.0.records.0.comparisonValue"),
    ),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, largeRole("inter"), 150);
  }, /groups\.0\.records\.0\.comparisonValue/);
});

test("duplicate review stack rejects missing glyphs in both preflight and checked SSR drawing", () => {
  const base = stockContracts[preset].defaultInput;
  const unsupported = {
    ...base,
    groups: [
      {
        ...base.groups[0],
        records: [
          { ...base.groups[0].records[0], comparisonValue: "界 value" },
          base.groups[0].records[1],
        ],
      },
      base.groups[1],
    ],
  };
  const source = getChartSource("figtreeStudio");
  const report = fixtures.report(preset, unsupported, source);
  assert.equal(report.ok, false);
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "groups.0.records.0.comparisonValue" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
  assert.throws(() => {
    return fixtures.render(preset, unsupported, source, 150);
  }, /groups\.0\.records\.0\.comparisonValue/);
});
