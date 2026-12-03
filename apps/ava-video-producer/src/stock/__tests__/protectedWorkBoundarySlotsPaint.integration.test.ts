/** Protected Work Boundary checked paint, face matrix, and legacy guards. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getRequestPositionFromInputAndFrame } from "../presets/ProtectedWorkBoundary/getRequestPositionFromInputAndFrame";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { RevenueBoundaryApertureSupportFixtures as fixtures } from "./RevenueBoundaryApertureSupportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/ProtectedWorkBoundary/ProtectedWorkBoundary.schema";

const preset = "protected-work-boundary";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: fixtures.theme(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _assertPaintedFrame(
  input: Input,
  source: VideoThemeSource,
  frame: number,
): void {
  const theme = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const requestPose = getRequestPositionFromInputAndFrame({
    frame,
    input,
    motion,
  });
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    const livePose =
      slot.slotId === "request.label"
        ? { x: requestPose.x + 7, y: requestPose.y + 20 }
        : undefined;
    assertGeospatialSlotPaint(measured.value, markup, livePose);
  });
}

test("protected work boundary painted SVG spans match preflight across defer and reschedule poses", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const figtreeSource = fixtures.theme("figtreeStudio");
  assert.equal(fixtures.report(preset, defaultInput, figtreeSource).ok, true);
  [39, 76, 90, 150].forEach((frame) => {
    _assertPaintedFrame(defaultInput, figtreeSource, frame);
  });

  const rescheduleControl: Input = {
    ...stockContracts[preset].fixtures[3].input,
    labels: {
      ...stockContracts[preset].fixtures[3].input.labels,
      work: " ",
      learning: " ",
    },
  };
  const interSource = fixtures.theme("inter");
  const rescheduleReport = fixtures.report(
    preset,
    rescheduleControl,
    interSource,
  );
  assert.equal(
    rescheduleReport.ok,
    true,
    JSON.stringify(rescheduleReport.issues),
  );
  [77, 118, 150].forEach((frame) => {
    _assertPaintedFrame(rescheduleControl, interSource, frame);
  });
});

test("protected work boundary admits and paints all twelve primary face and weight instances", () => {
  const input = stockContracts[preset].defaultInput;
  PRIMARY_FONTS.forEach((font) => {
    PRIMARY_WEIGHTS.forEach((weight) => {
      const source = _patchSemantic(
        { text: { graphic: { data: { weight } } } },
        font,
      );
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

test("protected work boundary rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyph: Input = {
    ...stockContracts[preset].defaultInput,
    workerLabel: "Team member 界",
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
        issue.slotId === "workerLabel" &&
        issue.reason === "unsupported-sequence"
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
