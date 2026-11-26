/** Catchment Union Gaps checked SVG paint parity and motion sync tests. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getCatchmentTimelineFromTheme } from "../presets/CatchmentUnionGaps/CatchmentUnionGapsTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { BoundaryBoundedCarbonCatchmentFixtures as fixtures } from "./BoundaryBoundedCarbonCatchmentFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/CatchmentUnionGaps/CatchmentUnionGaps.schema";

const preset = "catchment-union-gaps";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertTimelineMatchesMotion(
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getCatchmentTimelineFromTheme(theme)[frame];
  const progress = motion.ramp(
    frame,
    36,
    motion.scale(72),
    motion.travel.easing,
  );
  assert.ok(Math.abs(pose.progress - progress) < 1e-5);
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  _assertTimelineMatchesMotion(source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("catchment union painted SVG spans match preflight for households and members measures", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 72, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("catchment union admits and paints all twelve primary face and weight instances", () => {
  const input = stockContracts[preset].defaultInput;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, input, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("catchment union rejects missing glyphs only in the active measure slot while admitting Classic", () => {
  const base = stockContracts[preset].defaultInput;
  const missingMembers: Input = {
    ...base,
    measure: "members",
    copy: { ...base.copy, members: "People 界" },
  };
  const inactiveMembers: Input = { ...missingMembers, measure: "households" };
  const figtree = fixtures.theme("figtreeStudio");

  const failReport = fixtures.report(preset, missingMembers, figtree);
  assert.equal(failReport.ok, false);
  assert.ok(
    failReport.issues.some((issue) => {
      return (
        issue.slotId === "copy.members" &&
        issue.reason === "unsupported-sequence"
      );
    }),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, missingMembers, figtree, 150);
  });

  assert.equal(fixtures.report(preset, inactiveMembers, figtree).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, inactiveMembers, figtree, 150);
  });

  const classic = fixtures.theme("arial");
  assert.equal(fixtures.report(preset, missingMembers, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingMembers, classic, 150);
  });
});
