/** Shared Jig Preparation checked SVG paint parity across phases and travel. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getJigSceneFromFrame } from "../presets/SharedJigPreparation/getJigSceneFromFrame";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { PanelJigTableWeaveFixtures as fixtures } from "./PanelJigTableWeaveFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/SharedJigPreparation/SharedJigPreparation.schema";

const preset = "shared-jig-preparation";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getExpectedPose(
  slotId: string,
  guideX: number,
): Readonly<{ x: number; y: number }> | undefined {
  if (slotId === "makerLabel") {
    return { x: Math.min(610, guideX - 40), y: 550 };
  }
  if (slotId === "guide.label") {
    return { x: Math.min(690, guideX), y: 132 };
  }
  return undefined;
}

function _getPaintedIds(input: Readonly<Input>, frame: number): string[] {
  const actionId =
    frame < 49
      ? "labels.prepare"
      : frame < 131
        ? "labels.apply"
        : "labels.retained";
  return [
    actionId,
    "labels.example",
    ...input.collaborators.flatMap((_collaborator, index) => {
      return [
        `collaborators.${index}.label`,
        `collaborators.${index}.workpieceLabel`,
      ];
    }),
    "makerLabel",
    "guide.label",
  ];
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const resolved = makeResolvedVideoThemeFromSource(source);
  const scene = getJigSceneFromFrame({
    frame,
    input,
    motion: makeVideoMotionFromTokens(resolved.semantic.motion),
  });
  const slotMap = new Map(
    fixtures.slots(preset, input, source).map((slot) => {
      return [slot.slotId, slot];
    }),
  );
  _getPaintedIds(input, frame).forEach((slotId) => {
    const slot = slotMap.get(slotId);
    assert.ok(slot, `missing slot ${slotId}`);
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slotId);
    assertGeospatialSlotPaint(
      measured.value,
      markup,
      _getExpectedPose(slotId, scene.guideX),
    );
  });
}

test("shared jig preparation painted SVG spans match preflight across prepare, apply, and retained poses", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 30, 55, 90, 125, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("shared jig preparation admits and paints all twelve primary face and weight instances", () => {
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
      _assertPaintedFrame(input, source, 90);
    });
  });
});

test("shared jig preparation rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    makerLabel: "Maker 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "makerLabel" &&
          issue.reason === "unsupported-sequence"
        );
      }),
      `${font}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, missingGlyphInput, source, 90);
    });
  });
  const classicTheme = fixtures.theme("arial");
  assert.equal(
    fixtures.report(preset, missingGlyphInput, classicTheme).ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, missingGlyphInput, classicTheme, 90);
  });
});
