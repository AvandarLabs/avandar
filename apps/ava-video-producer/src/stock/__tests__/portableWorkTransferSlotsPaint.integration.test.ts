/** Portable Work Transfer checked paint, face matrix, and glyph guards. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getTransferSceneFromFrame } from "../presets/PortableWorkTransfer/getTransferSceneFromFrame";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/PortableWorkTransfer/PortableWorkTransfer.schema";

const preset = "portable-work-transfer";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _createClearedTransferInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    artifacts: [
      { id: "a", label: "Notes", kind: "note" },
      { id: "b", label: "Sheet", kind: "sheet" },
    ],
  };
}

function _getDynamicCaptionId(input: Input, frame: number): string {
  if (frame < 93) {
    return "labels.copies";
  }
  if (frame < 130) {
    return "labels.portable";
  }
  return input.transferState === "accepted"
    ? "labels.received"
    : "labels.pending";
}

function _getSlotPoseAtFrame(
  input: Input,
  scene: ReturnType<typeof getTransferSceneFromFrame>,
  frame: number,
  slotId: string,
): { mounted: boolean; pose?: { x: number; y: number } } {
  const isClosed = frame >= 92 && scene.opening === 0;
  if (
    slotId === "labels.copies" ||
    slotId === "labels.portable" ||
    slotId === "labels.received" ||
    slotId === "labels.pending"
  ) {
    const active = _getDynamicCaptionId(input, frame);
    const x =
      frame < 93
        ? scene.folioX
        : frame >= 130 && input.transferState === "accepted"
          ? 350
          : 640;
    return { mounted: slotId === active, pose: { x, y: 124 } };
  }
  const coverMatch = slotId.match(/^artifacts\.(\d+)\.cover\.label$/);
  if (coverMatch) {
    const index = Number(coverMatch[1]);
    return {
      mounted: isClosed,
      pose: { x: scene.folioX + 22, y: 238 + index * 86 },
    };
  }
  const copyMatch = slotId.match(/^artifacts\.(\d+)\.copy\.(label|id)$/);
  if (copyMatch) {
    const index = Number(copyMatch[1]);
    const yOffset = copyMatch[2] === "label" ? 15 : 62;
    return {
      mounted: true,
      pose: {
        x: scene.copies[index].x + 36,
        y: scene.copies[index].y + yOffset,
      },
    };
  }
  return { mounted: true };
}

function _assertPaintedFrame(
  input: Input,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const motion = makeVideoMotionFromTokens(
    makeResolvedVideoThemeFromSource(source).semantic.motion,
  );
  const scene = getTransferSceneFromFrame({ motion, frame, input });
  fixtures.slots(preset, input, source).forEach((slot) => {
    const state = _getSlotPoseAtFrame(input, scene, frame, slot.slotId);
    if (!state.mounted) {
      return;
    }
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(measured.value, markup, state.pose);
  });
}

test("portable work transfer painted SVG spans match preflight across packing, travel, cover, and unload poses", () => {
  const acceptedInput = _createClearedTransferInput();
  const figtreeSource = fixtures.theme("figtreeStudio");
  assert.equal(fixtures.report(preset, acceptedInput, figtreeSource).ok, true);
  [24, 60, 100, 126, 150].forEach((frame) => {
    _assertPaintedFrame(acceptedInput, figtreeSource, frame);
  });

  const pendingInput = stockContracts[preset].fixtures[1].input;
  const interSource = fixtures.theme("inter");
  assert.equal(fixtures.report(preset, pendingInput, interSource).ok, true);
  [24, 100, 150].forEach((frame) => {
    _assertPaintedFrame(pendingInput, interSource, frame);
  });
});

test("portable work transfer admits and paints all twelve primary face and weight instances", () => {
  const input = _createClearedTransferInput();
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

test("portable work transfer rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyph: Input = {
    ..._createClearedTransferInput(),
    ownerLabel: "Owner 界",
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
        issue.slotId === "ownerLabel" && issue.reason === "unsupported-sequence"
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
