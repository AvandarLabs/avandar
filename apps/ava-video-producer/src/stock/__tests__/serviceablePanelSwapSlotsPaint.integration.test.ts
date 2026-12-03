/** Serviceable Panel Swap checked SVG paint parity across static and travel. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getServiceSceneFromFrame } from "../presets/ServiceablePanelSwap/getServiceSceneFromFrame";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { PanelJigTableWeaveFixtures as fixtures } from "./PanelJigTableWeaveFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/ServiceablePanelSwap/ServiceablePanelSwap.schema";

const preset = "serviceable-panel-swap";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getExpectedPose(
  slotId: string,
  targetIndex: number,
  originalX: number,
  originalY: number,
  replacementX: number,
  replacementY: number,
): Readonly<{ x: number; y: number }> | undefined {
  if (slotId === `modules.${targetIndex}.label`) {
    return { x: originalX + 10, y: originalY + 24 };
  }
  if (slotId === "replacement.label") {
    return { x: replacementX + 10, y: replacementY + 24 };
  }
  return undefined;
}

function _getPaintedIds(input: Readonly<Input>, frame: number): string[] {
  return [
    "labels.whole",
    "labels.retained",
    "labels.example",
    "workerLabel",
    ...(frame >= 117 ? ["labels.changed", "labels.removed"] : []),
    ...input.modules.map((_module, index) => {
      return `modules.${index}.label`;
    }),
    "replacement.label",
  ];
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const resolved = makeResolvedVideoThemeFromSource(source);
  const scene = getServiceSceneFromFrame({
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
      _getExpectedPose(
        slotId,
        scene.targetIndex,
        scene.original.x,
        scene.original.y,
        scene.replacement.x,
        scene.replacement.y,
      ),
    );
  });
}

test("serviceable panel swap painted SVG spans match preflight across setup, travel, and hold frames", () => {
  const source = fixtures.theme("figtreeStudio");
  [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[1].input,
    stockContracts[preset].fixtures[3].input,
  ].forEach((input) => {
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 60, 84, 90, 100, 117, 150].forEach((frame) => {
      _assertPaintedFrame(input, source, frame);
    });
  });
});

test("serviceable panel swap admits and paints all twelve primary face and weight instances", () => {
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

test("serviceable panel swap rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyphInput: Input = {
    ...stockContracts[preset].defaultInput,
    workerLabel: "Maintainer 界",
  };
  PRIMARY_FONTS.forEach((font) => {
    const source = fixtures.theme(font);
    const report = fixtures.report(preset, missingGlyphInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "workerLabel" &&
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
