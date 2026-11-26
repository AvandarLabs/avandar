/** Linked Parameter Rehearsal checked SVG paint parity across phases. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { evaluateAffineRule } from "../presets/LinkedParameterRehearsal/evaluateAffineRule";
import { getRehearsalStateFromInputAndFrame } from "../presets/LinkedParameterRehearsal/getRehearsalStateFromInputAndFrame";
import { getRehearsalTimelineFromTheme } from "../presets/LinkedParameterRehearsal/LinkedParameterRehearsalTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { JournalParameterOfflinePocketFixtures as fixtures } from "./JournalParameterOfflinePocketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/LinkedParameterRehearsal/LinkedParameterRehearsal.schema";

const preset = "linked-parameter-rehearsal";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _createClearInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    outputs: [base.outputs[2], base.outputs[0], base.outputs[1]],
  };
}

function _isSlotPaintedAtFrame(slotId: string, frame: number): boolean {
  if (slotId === "phaseLabels.baseline") {
    return frame < 84;
  }
  if (slotId === "phaseLabels.trial") {
    return frame >= 84 && frame < 144;
  }
  if (slotId === "phaseLabels.restored") {
    return frame >= 144;
  }
  return true;
}

function _getLiveSlotText(
  slotId: string,
  sourceValue: number,
  outputValues: readonly number[],
): string | undefined {
  if (slotId === "source.value") {
    return String(sourceValue);
  }
  const match = slotId.match(/^outputs\.(\d+)\.value$/);
  return match ? String(outputValues[Number(match[1])]) : undefined;
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const resolved = makeResolvedVideoThemeFromSource(source);
  const pose = getRehearsalTimelineFromTheme(input, resolved)[frame];
  const liveState = getRehearsalStateFromInputAndFrame({
    frame,
    input,
    motion: makeVideoMotionFromTokens(resolved.semantic.motion),
  });
  const liveOutputs = input.outputs.map((output) => {
    return evaluateAffineRule({
      source: liveState.value,
      multiplier: output.multiplier,
      offset: output.offset,
    });
  });
  assert.ok(Math.abs(liveState.value - pose.sourceValue) < 1e-5);
  liveOutputs.forEach((value, index) => {
    assert.ok(Math.abs(value - pose.outputValues[index]) < 1e-5);
  });
  fixtures
    .slots(preset, input, source)
    .filter((slot) => {
      return _isSlotPaintedAtFrame(slot.slotId, frame);
    })
    .forEach((slot) => {
      const liveText = _getLiveSlotText(
        slot.slotId,
        liveState.value,
        liveOutputs,
      );
      const effectiveSlot = liveText ? { ...slot, text: liveText } : slot;
      const measured = getStockTextLayoutFromSlot(effectiveSlot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    });
}

test("linked parameter rehearsal painted SVG spans match preflight across baseline, mid-travel, trial, and restored frames", () => {
  const source = fixtures.theme("figtreeStudio");
  const clearInput = _createClearInput();
  const report = fixtures.report(preset, clearInput, source);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  [24, 60, 84, 120, 150].forEach((frame) => {
    _assertPaintedFrame(clearInput, source, frame);
  });
});

test("linked parameter rehearsal admits and paints all twelve primary face and weight instances", () => {
  const clearInput = _createClearInput();
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, clearInput, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertPaintedFrame(clearInput, source, 60);
      _assertPaintedFrame(clearInput, source, 150);
    });
  });
});

test("linked parameter rehearsal rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ..._createClearInput(),
    contextLabel: "Arithmetic example 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "contextLabel" &&
          issue.reason === "unsupported-sequence"
        );
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 150);
    });
  });
  const classicTheme = fixtures.theme("arial");
  assert.equal(
    fixtures.report(preset, missingGlyphInput, classicTheme).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classicTheme, 150);
  });
});
