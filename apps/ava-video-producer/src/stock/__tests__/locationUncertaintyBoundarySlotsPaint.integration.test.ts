/** Location Uncertainty Boundary checked SVG paint parity across phases. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getLocationTimelineFromTheme } from "../presets/LocationUncertaintyBoundary/LocationUncertaintyBoundaryTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/LocationUncertaintyBoundary/LocationUncertaintyBoundary.schema";

const preset = "location-uncertainty-boundary";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertLiveTimelineAgreement(
  source: VideoThemeSource,
  frame: number,
  markup: string,
): void {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const pose = getLocationTimelineFromTheme(resolved)[frame];
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const liveFootprint = motion.ramp(frame, 36, motion.scale(48));
  const liveLift = motion.ramp(frame, 60, motion.scale(36));
  const liveBracket = motion.ramp(frame, 72, motion.scale(36));
  assert.ok(Math.abs(liveFootprint - pose.footprintRamp) < 1e-5);
  assert.ok(Math.abs(liveLift - pose.lift) < 1e-5);
  assert.ok(Math.abs(liveBracket - pose.bracketRamp) < 1e-5);
  const liftMatch = markup.match(
    /data-possible-district="[^"]*" transform="translate\(0 ([^)]+)\)"/,
  );
  if (liftMatch) {
    assert.ok(Math.abs(Number(liftMatch[1]) - -8 * pose.lift) < 1e-5);
  }
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  _assertLiveTimelineAgreement(source, frame, markup);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

function _assertIsolatedThrow(
  input: Readonly<Input>,
  slotId: string,
  source: VideoThemeSource,
): void {
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.map((issue) => {
      return `${issue.slotId}:${issue.reason}`;
    }),
    [`${slotId}:unsupported-sequence`],
  );
  assert.throws(
    () => {
      return fixtures.renderDirect(preset, input, source, 150);
    },
    new RegExp(slotId.replaceAll(".", "\\.")),
  );
}

test("location uncertainty boundary painted SVG spans match preflight across phases and toggles", () => {
  const source = fixtures.theme("figtreeStudio");
  const base = stockContracts[preset].defaultInput;
  const hiddenFootprints: Input = { ...base, showOtherFootprints: false };
  [
    base,
    hiddenFootprints,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 54, 78, 90, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("location uncertainty boundary admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 78);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("location uncertainty boundary isolates every checked label component and keeps Classic", () => {
  const base = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  const cases: ReadonlyArray<{ input: Input; slotId: string }> = [
    {
      input: { ...base, copy: { ...base.copy, unit: "Unit 界" } },
      slotId: "copy.unit",
    },
    {
      input: {
        ...base,
        districts: [
          base.districts[0],
          { ...base.districts[1], label: "D2 界" },
        ],
      },
      slotId: "districts.1.label",
    },
    {
      input: {
        ...base,
        locations: [
          base.locations[0],
          base.locations[1],
          { ...base.locations[2], label: "Site 界" },
        ],
      },
      slotId: "assignments.2.label",
    },
  ];
  cases.forEach(({ input, slotId }) => {
    _assertIsolatedThrow(input, slotId, source);
  });
  const classicSource = fixtures.classic();
  assert.equal(fixtures.report(preset, cases[0].input, classicSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, cases[0].input, classicSource, 150);
  });
});
