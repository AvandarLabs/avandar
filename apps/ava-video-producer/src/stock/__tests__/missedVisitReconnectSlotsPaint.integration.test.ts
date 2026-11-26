/** Missed Visit Reconnect SVG paint and pure timeline parity tests. */

import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getMissedVisitTimelineFromTheme } from "../presets/MissedVisitReconnect/MissedVisitReconnectTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/MissedVisitReconnect/MissedVisitReconnect.schema";

const preset = "missed-visit-reconnect";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

function _patchTempoSource(tempo: number): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { tempo: { selected: tempo } },
          semantic: { motion: { tempo: "$atomic.tempo.selected" } },
        },
      },
    },
  });
}

function _assertMotionAgreement(
  input: Readonly<Input>,
  tempo: number,
  frame: number,
): void {
  const resolved = makeResolvedVideoThemeFromSource(_patchTempoSource(tempo));
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getMissedVisitTimelineFromTheme(input, resolved)[frame];
  const expectedWorkerY = input.cases.reduce((position, _item, index) => {
    return Motion.mix({
      t: motion.ramp(
        frame,
        39 + index * motion.scaleStagger(9),
        motion.scale(7),
        motion.travel.easing,
      ),
      from: position,
      to: 160 + index * 48,
    });
  }, 160);
  const attendedX = Motion.mix({
    t: motion.ramp(frame, 91, motion.sheet, motion.travel.easing),
    from: 240,
    to: 830,
  });
  const bookedX = Motion.mix({
    t: motion.ramp(
      frame,
      79 + motion.stagger.list,
      motion.scale(14),
      motion.entrance.easing,
    ),
    from: 310,
    to: 560,
  });
  assert.ok(Math.abs(pose.workerY - expectedWorkerY) < 1e-5);
  assert.ok(Math.abs(pose.returningPersonX[0] - attendedX) < 1e-5);
  assert.ok(Math.abs((pose.bookingTabX[1] ?? 0) - bookedX) < 1e-5);
}

test("missed visit reconnect pure timeline agrees with makeVideoMotionFromTokens within 1e-5", () => {
  const input = stockContracts[preset].defaultInput;
  [0.8, 1, 1.5].forEach((tempo) => {
    [0, 42, 84, 96, 108, 150].forEach((frame) => {
      _assertMotionAgreement(input, tempo, frame);
    });
  });
});

test("missed visit reconnect painted SVG spans match preflight across phases and toggles", () => {
  const input = stockContracts[preset].defaultInput;
  const source = fixtures.theme("figtreeStudio");
  assert.equal(fixtures.report(preset, input, source).ok, true);
  [30, 96, 150].forEach((frame) => {
    _assertPaintedFrame(input, source, frame);
  });
  const toggled = {
    ...input,
    showOutcomeLedger: false,
    showAttemptCount: false,
  };
  const hiddenMarkup = fixtures.render(preset, toggled, source, 150);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="outcomes\./);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="ledger\.attemptTotal"/);
});

test("missed visit reconnect admits and paints all twelve primary face and weight instances", () => {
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

test("missed visit reconnect rejects missing glyphs under curated faces while admitting Classic", () => {
  const base = stockContracts[preset].defaultInput;
  const missingGlyphInput: Input = {
    ...base,
    sceneLabel: "Reconnect 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "sceneLabel" &&
          issue.reason === "unsupported-sequence"
        );
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 150);
    });
  });
  const classic = fixtures.theme("arial");
  assert.equal(fixtures.report(preset, missingGlyphInput, classic).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classic, 150);
  });
});
