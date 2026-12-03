/** Scope Aperture checked paint, face matrix, and legacy guards. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { RevenueBoundaryApertureSupportFixtures as fixtures } from "./RevenueBoundaryApertureSupportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/ScopeAperture/ScopeAperture.schema";

const preset = "scope-aperture";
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
  const markup = fixtures.render(preset, input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    const localPose = slot.slotId.startsWith("topics.")
      ? { x: 0, y: 0 }
      : undefined;
    assertGeospatialSlotPaint(measured.value, markup, localPose);
  });
}

test("scope aperture painted SVG spans match preflight across contraction poses", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const figtreeSource = fixtures.theme("figtreeStudio");
  assert.equal(fixtures.report(preset, defaultInput, figtreeSource).ok, true);
  [36, 84, 108, 150].forEach((frame) => {
    _assertPaintedFrame(defaultInput, figtreeSource, frame);
  });

  const changedInput = stockContracts[preset].fixtures[3].input;
  const interSource = fixtures.theme("inter");
  assert.equal(fixtures.report(preset, changedInput, interSource).ok, true);
  [36, 84, 108, 150].forEach((frame) => {
    _assertPaintedFrame(changedInput, interSource, frame);
  });
});

test("scope aperture admits and paints all twelve primary face and weight instances", () => {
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

test("scope aperture rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const denseCjkInput = stockContracts[preset].fixtures[2].input;
  const classicReport = fixtures.report(
    preset,
    denseCjkInput,
    fixtures.theme("arial"),
  );
  assert.equal(classicReport.ok, true, JSON.stringify(classicReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, denseCjkInput, fixtures.theme("arial"), 150);
  });

  const curatedReport = fixtures.report(
    preset,
    denseCjkInput,
    fixtures.theme("figtreeStudio"),
  );
  assert.equal(curatedReport.ok, false);
  assert.ok(
    curatedReport.issues.some((issue) => {
      return (
        issue.slotId === "broadTopic" && issue.reason === "unsupported-sequence"
      );
    }),
    JSON.stringify(curatedReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(
      preset,
      denseCjkInput,
      fixtures.theme("figtreeStudio"),
      150,
    );
  });
});
