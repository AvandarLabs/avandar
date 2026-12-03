/** Equal Count Unequal Volume checked paint, face matrix, and guards. */
import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { PermissionVolumeExpertiseRecognitionFixtures as fixtures } from "./PermissionVolumeExpertiseRecognitionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/EqualCountUnequalVolume/EqualCountUnequalVolume.schema";

const preset = "equal-count-unequal-volume";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _assertPaintedFrame(
  input: Input,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const alignment = Motion.ramp({
    frame,
    at: 12,
    dur: motion.scale(36),
    easing: motion.travel.easing,
  });
  const group1Offset = Motion.mix({ t: alignment, from: 73, to: 55 }) - 55;
  fixtures.slots(preset, input, source).forEach((slot) => {
    if (
      frame < 111 &&
      (slot.slotId.endsWith(".totalLabel") ||
        slot.slotId.endsWith(".totalValue"))
    ) {
      return;
    }
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    const isGroup1Item = slot.slotId.startsWith("groups.1.items.");
    const pose = isGroup1Item
      ? { x: slot.x + group1Offset, y: slot.y }
      : undefined;
    assertGeospatialSlotPaint(measured.value, markup, pose);
  });
}

test("equal count unequal volume painted SVG spans match preflight across unaligned, aligning, and settled poses", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const figtreeSource = fixtures.theme("figtreeStudio");
  assert.equal(fixtures.report(preset, defaultInput, figtreeSource).ok, true);
  [0, 30, 111, 150].forEach((frame) => {
    _assertPaintedFrame(defaultInput, figtreeSource, frame);
  });

  const changedInput = stockContracts[preset].fixtures[3].input;
  const interSource = fixtures.theme("inter");
  assert.equal(fixtures.report(preset, changedInput, interSource).ok, true);
  [0, 30, 150].forEach((frame) => {
    _assertPaintedFrame(changedInput, interSource, frame);
  });
});

test("equal count unequal volume admits and paints all twelve primary face and weight instances", () => {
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

test("equal count unequal volume rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyph: Input = {
    ...stockContracts[preset].defaultInput,
    copy: {
      ...stockContracts[preset].defaultInput.copy,
      count: "Item count 界",
    },
  };
  const classicReport = fixtures.report(
    preset,
    missingGlyph,
    fixtures.theme("arial"),
  );
  assert.equal(classicReport.ok, true, JSON.stringify(classicReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyph, fixtures.theme("arial"), 150);
  });

  const curatedReport = fixtures.report(
    preset,
    missingGlyph,
    fixtures.theme("figtreeStudio"),
  );
  assert.equal(curatedReport.ok, false);
  assert.ok(
    curatedReport.issues.some((issue) => {
      return (
        issue.slotId === "copy.count" && issue.reason === "unsupported-sequence"
      );
    }),
    JSON.stringify(curatedReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(
      preset,
      missingGlyph,
      fixtures.theme("figtreeStudio"),
      150,
    );
  });
});
