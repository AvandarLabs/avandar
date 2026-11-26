/** Person-Led Support Calendar checked SVG paint parity across poses. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { AppointmentGeometry } from "../presets/PersonLedSupportCalendar/AppointmentGeometry";
import { getPlannerTimelineFromTheme } from "../presets/PersonLedSupportCalendar/PersonLedSupportCalendarTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SupportAllocationAlignmentGisFixtures as fixtures } from "./SupportAllocationAlignmentGisFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PersonLedSupportCalendar/PersonLedSupportCalendar.schema";

const preset = "person-led-support-calendar";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _createMovingLabelInput(): Input {
  const base = stockContracts[preset].fixtures[1].input;
  return {
    ...base,
    commitments: [
      base.commitments[0],
      {
        ...base.commitments[1],
        label: "-",
        agreedBandId: base.timeBands[1].id,
      },
    ],
  };
}

function _getLiveSlotPose(
  input: Readonly<Input>,
  source: VideoThemeSource,
  slot: Readonly<TextSlot>,
  frame: number,
): { x: number; y: number } | undefined {
  if (slot.slotId !== "commitments.1.label") {
    return undefined;
  }
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getPlannerTimelineFromTheme(input, theme)[frame];
  const live = AppointmentGeometry.fromInput({ input, frame, motion });
  const x = live.x + 4;
  const y = live.y + 20;
  assert.ok(
    Math.abs(x - (pose.supportX + 4)) < 1e-3 &&
      Math.abs(y - (pose.supportY + 20)) < 1e-3,
  );
  return { x, y };
}

function _isSlotMountedAtFrame(slotId: string, frame: number): boolean {
  if (slotId === "commitments.1.proposalLabel") {
    return frame < 100;
  }
  if (slotId === "commitments.1.label") {
    return frame >= 100;
  }
  return true;
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    if (!_isSlotMountedAtFrame(slot.slotId, frame)) {
      return;
    }
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(
      measured.value,
      markup,
      _getLiveSlotPose(input, source, slot, frame),
    );
  });
}

test("person-led support calendar painted SVG spans match preflight across proposal, live carry, and settled frames", () => {
  const input = _createMovingLabelInput();
  const slowSource = fixtures.patchTheme({
    font: "figtreeStudio",
    patch: {
      other: {
        video: {
          atomic: { tempo: { slow: 0.8 } },
          semantic: { motion: { tempo: "$atomic.tempo.slow" } },
        },
      },
    },
  });
  const report = fixtures.report(preset, input, slowSource);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  [18, 44, 76, 105, 150].forEach((frame) => {
    _assertPaintedFrame(input, slowSource, frame);
  });
});

test("person-led support calendar admits and paints all twelve primary face and weight instances", () => {
  const input = stockContracts[preset].fixtures[1].input;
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

test("person-led support calendar rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const base = stockContracts[preset].fixtures[1].input;
  const missingGlyphInput: Input = {
    ...base,
    copy: { ...base.copy, goal: "Keep care 界" },
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "copy.goal" &&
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
