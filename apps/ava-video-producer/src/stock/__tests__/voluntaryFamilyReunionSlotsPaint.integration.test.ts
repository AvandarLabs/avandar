/** Voluntary Family Reunion checked SVG paint and live motion parity. */

import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getReunionTimelineFromTheme } from "../presets/VoluntaryFamilyReunion/VoluntaryFamilyReunionTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/VoluntaryFamilyReunion/VoluntaryFamilyReunion.schema";

const preset = "voluntary-family-reunion";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _isSlotMountedAtFrame(slotId: string, frame: number): boolean {
  if (slotId === "invitations.0.acceptance") {
    return frame >= 36;
  }
  if (slotId === "invitations.1.acceptance") {
    return frame >= 54;
  }
  return true;
}

function _assertLiveFrameParity(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const pose = getReunionTimelineFromTheme(input, resolved)[frame];
  const liveTravel = motion.ramp(
    frame,
    60,
    motion.scale(48),
    motion.travel.easing,
  );
  const numMembers = pose.members.length;
  const liveXBySlot = new Map<string, number>();
  pose.members.forEach((member) => {
    const startX =
      (member.groupIndex === 0 ? 100 : 680) + member.memberIndex * 90;
    const finalX = 480 + (member.globalIndex - (numMembers - 1) / 2) * 90;
    const liveX = Motion.mix({ t: liveTravel, from: startX, to: finalX });
    assert.ok(Math.abs(liveX - member.x) < 1e-5);
    liveXBySlot.set(
      `groups.${member.groupIndex}.members.${member.memberIndex}.label`,
      liveX,
    );
  });
  const markup = fixtures.render(preset, input, source, frame);
  fixtures
    .slots(preset, input, source)
    .filter((slot) => {
      return _isSlotMountedAtFrame(slot.slotId, frame);
    })
    .forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      const liveX = liveXBySlot.get(slot.slotId);
      assertGeospatialSlotPaint(
        measured.value,
        markup,
        liveX === undefined ? undefined : { x: liveX, y: slot.y },
      );
    });
}

test("voluntary reunion painted SVG spans match preflight across acceptance and travel frames", () => {
  const source = fixtures.theme("figtreeStudio");
  const defaultInput = stockContracts[preset].defaultInput;
  const shownMembers = stockContracts[preset].fixtures[3].input;
  [defaultInput, shownMembers].forEach((input) => {
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [24, 45, 84, 150].forEach((frame) => {
      _assertLiveFrameParity(input, source, frame);
    });
  });
  const hiddenMarkup = fixtures.render(preset, defaultInput, source, 150);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="groups\.\d+\.members\./);
});

test("voluntary reunion admits and paints all twelve primary face and weight instances", () => {
  const shownMembers = stockContracts[preset].fixtures[3].input;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = fixtures.patchDataText({ font, weight });
      const report = fixtures.report(preset, shownMembers, source);
      assert.equal(
        report.ok,
        true,
        `${font}/${weight}:${JSON.stringify(report.issues)}`,
      );
      _assertLiveFrameParity(shownMembers, source, 84);
      _assertLiveFrameParity(shownMembers, source, 150);
    });
  });
});

test("voluntary reunion rejects missing glyphs on curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    meetingLabel: "Community meeting 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "meetingLabel" &&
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
