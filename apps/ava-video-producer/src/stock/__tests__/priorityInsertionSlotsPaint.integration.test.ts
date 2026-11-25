/** Priority Insertion checked SVG paint parity across moving poses. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getPriorityTimelineFromTheme } from "../presets/PriorityInsertion/PriorityInsertionTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { PriorityRejectRevisionScheduleFixtures as fixtures } from "./PriorityRejectRevisionScheduleFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PriorityInsertion/PriorityInsertion.schema";

const preset = "priority-insertion";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getLiveSlotPose(
  input: Readonly<Input>,
  source: VideoThemeSource,
  slot: Readonly<TextSlot>,
  frame: number,
): { x: number; y: number } | undefined {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getPriorityTimelineFromTheme(input, theme)[frame];
  const insertion = input.queue.findIndex(propEq("id", input.insertBeforeId));
  const insertionY = 190 + 58 * insertion;
  if (slot.slotId === "incomingItem.label") {
    const incoming = motion.ramp(
      frame,
      120,
      motion.scale(12),
      motion.travel.easing,
    );
    const spur = motion.ramp(
      frame,
      108,
      motion.scale(12),
      motion.travel.easing,
    );
    const x = 580 + (100 - 580) * incoming + 16;
    const y = 276 + (insertionY - 276) * spur + 19;
    assert.ok(
      Math.abs(x - (pose.incomingX + 16)) < 1e-5 &&
        Math.abs(y - (pose.incomingY + 19)) < 1e-5,
    );
    return { x, y };
  }
  const match = slot.slotId.match(/^queue\.(\d+)\.label$/);
  if (!match) {
    return undefined;
  }
  const index = Number(match[1]);
  const shift = motion.ramp(frame, 64, motion.scale(44), motion.travel.easing);
  const y = 190 + 58 * (index + (index >= insertion ? shift : 0)) + 19;
  assert.ok(Math.abs(y - (pose.queueYs[index] + 19)) < 1e-5);
  return { x: 116, y };
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(
      measured.value,
      markup,
      _getLiveSlotPose(input, source, slot, frame),
    );
  });
}

test("priority insertion painted SVG spans match preflight at initial, mid-travel, and settled frames", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[2].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [38, 86, 114, 126, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("priority insertion admits and paints all twelve primary face and weight instances", () => {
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

test("priority insertion rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    priorityLabel: "Move ahead 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "priorityLabel" &&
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
