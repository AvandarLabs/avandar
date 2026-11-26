/** Recipient Confirmed Handover checked SVG paint parity across poses. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getHandoverPositionFromInputAndFrame } from "../presets/RecipientConfirmedHandover/getHandoverPositionFromInputAndFrame";
import { getHandoverTimelineFromTheme } from "../presets/RecipientConfirmedHandover/getRecipientConfirmedHandoverTextSlots/getHandoverTimelineFromTheme";
import { getRecipientPoseFromInputAndFrame } from "../presets/RecipientConfirmedHandover/getRecipientPoseFromInputAndFrame";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { HandoverConvoyPracticeSatchelFixtures as fixtures } from "./HandoverConvoyPracticeSatchelFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/RecipientConfirmedHandover/RecipientConfirmedHandover.schema";

const preset = "recipient-confirmed-handover";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getLiveSlotAtFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  slot: Readonly<TextSlot>,
  frame: number,
): TextSlot {
  const match = slot.slotId.match(/^receipt\.rows\.(\d+)\.received$/);
  if (!match) {
    return slot;
  }
  const index = Number(match[1]);
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getHandoverTimelineFromTheme(input, theme)[frame];
  const liveCount = Array.from(
    { length: input.contents[index].selectedUnits },
    (_unused, unitIndex) => {
      return getHandoverPositionFromInputAndFrame({
        input,
        frame,
        contentIndex: index,
        unitIndex,
        motion,
      });
    },
  ).filter(propEq("travel", 1)).length;
  assert.equal(liveCount, pose.receivedCounts[index]);
  return { ...slot, text: String(liveCount) };
}

function _assertTimelineParity(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const pose = getHandoverTimelineFromTheme(input, theme)[frame];
  const recipient = getRecipientPoseFromInputAndFrame({ input, frame, motion });
  assert.ok(
    Math.abs(recipient.x - pose.recipientX) < 1e-5 &&
      Math.abs(recipient.y - pose.recipientY) < 1e-5 &&
      Math.abs(recipient.handX - pose.handX) < 1e-5 &&
      Math.abs(recipient.handY - pose.handY) < 1e-5,
  );
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  _assertTimelineParity(input, source, frame);
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const activeSlot = _getLiveSlotAtFrame(input, source, slot, frame);
    const measured = getStockTextLayoutFromSlot(activeSlot);
    assert.equal(measured.ok, true, activeSlot.slotId);
    assertGeospatialSlotPaint(measured.value, markup);
  });
}

test("recipient confirmed handover painted SVG spans match preflight across initial, pull, and settled frames", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 38, 52, 114, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("recipient confirmed handover admits and paints all twelve primary face and weight instances", () => {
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

test("recipient confirmed handover rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    scenarioCaption: "Handover 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "scenarioCaption" &&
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
