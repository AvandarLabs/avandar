/** Contour Sediment Retention checked SVG paint parity across faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getContourTimelineFromTheme } from "../presets/ContourSedimentRetention/ContourSedimentRetentionTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { ContourDoseObservationGlobeFixtures as fixtures } from "./ContourDoseObservationGlobeFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/ContourSedimentRetention/ContourSedimentRetention.schema";

const preset = "contour-sediment-retention";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const resolved = makeResolvedVideoThemeFromSource(source);
  const pose = getContourTimelineFromTheme(input, resolved)[frame];
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const place = motion.ramp(frame, 36, motion.scale(24), motion.travel.easing);
  const liveTreatmentX = Motion.mix({ t: place, from: 300, to: 510 });
  const liveTreatmentY = Motion.mix({ t: place, from: 155, to: 275 });
  const bypass = motion.ramp(frame, 60, motion.scale(10), motion.travel.easing);
  const outflow = motion.ramp(
    frame,
    70,
    motion.scale(20),
    motion.travel.easing,
  );
  const liveExportedX =
    frame < 70
      ? Motion.mix({ t: bypass, from: 300, to: 350 })
      : Motion.mix({ t: outflow, from: 350, to: 770 });
  assert.ok(Math.abs(liveTreatmentX - pose.treatmentX) < 1e-5);
  assert.ok(Math.abs(liveTreatmentY - pose.treatmentY) < 1e-5);
  assert.ok(Math.abs(liveExportedX - pose.exportedX) < 1e-5);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("contour sediment retention painted SVG spans match preflight and live motion across frames", () => {
  const source = fixtures.theme("figtreeStudio");
  const hiddenTrayInput: Input = {
    ...stockContracts[preset].defaultInput,
    showExportTray: false,
    intervention: {
      ...stockContracts[preset].defaultInput.intervention,
      kind: "stone-bund",
    },
  };
  [
    stockContracts[preset].defaultInput,
    hiddenTrayInput,
    stockContracts[preset].fixtures[1].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [24, 48, 65, 80, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("contour sediment retention admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 48);
      _assertPaintedFrame(input, source, 150);
    });
  });
});

test("contour sediment retention isolates SceneLabel throws and keeps Classic admission", () => {
  const base = stockContracts[preset].defaultInput;
  const disclaimerFailInput: Input = {
    ...base,
    copy: { ...base.copy, disclaimer: "Disclaimer 界" },
  };
  const source = fixtures.theme("figtreeStudio");
  const report = fixtures.report(preset, disclaimerFailInput, source);
  assert.equal(report.ok, false);
  assert.deepEqual(
    report.issues.map((issue) => {
      return `${issue.slotId}:${issue.reason}`;
    }),
    ["copy.disclaimer:unsupported-sequence"],
  );
  assert.throws(() => {
    return fixtures.renderDirect(preset, disclaimerFailInput, source, 150);
  }, /copy\.disclaimer/);
  const classicSource = fixtures.classic();
  assert.equal(
    fixtures.report(preset, disclaimerFailInput, classicSource).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, disclaimerFailInput, classicSource, 150);
  });
});
