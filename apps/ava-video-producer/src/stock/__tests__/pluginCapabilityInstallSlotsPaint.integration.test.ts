/** Plugin Capability Install checked paint, face matrix, and glyph guards. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  PLUGIN_UTILITY_SEATED_Y,
  PLUGIN_UTILITY_START_Y,
} from "../presets/PluginCapabilityInstall/PluginCapabilityInstallTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { PluginTransferSnapshotLeakFixtures as fixtures } from "./PluginTransferSnapshotLeakFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/PluginCapabilityInstall/PluginCapabilityInstall.schema";

const preset = "plugin-capability-install";
const PRIMARY_FONTS = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
const PRIMARY_WEIGHTS = [400, 500, 600, 700] as const;

function _getLiveInstallation(
  input: Input,
  source: VideoThemeSource,
  frame: number,
): number {
  if (input.installation.choice !== "install") {
    return 0;
  }
  const motion = makeVideoMotionFromTokens(
    makeResolvedVideoThemeFromSource(source).semantic.motion,
  );
  return motion.ramp(frame, 56, motion.scale(34), motion.travel.easing);
}

function _getLiveUtilityY(
  input: Input,
  source: VideoThemeSource,
  frame: number,
): number {
  const progress = _getLiveInstallation(input, source, frame);
  return (
    PLUGIN_UTILITY_START_Y +
    (PLUGIN_UTILITY_SEATED_Y - PLUGIN_UTILITY_START_Y) * progress
  );
}

function _isSlotMountedAtFrame(
  input: Input,
  source: VideoThemeSource,
  frame: number,
  slotId: string,
): boolean {
  const isInstall = input.installation.choice === "install";
  const progress = _getLiveInstallation(input, source, frame);
  if (slotId === "utility.label" || slotId === "utility.operationLabel") {
    return frame >= 12;
  }
  if (slotId === "copy.emptySocket") {
    return (
      progress < 1 && !(input.installation.choice === "defer" && frame >= 56)
    );
  }
  if (slotId === "copy.installed") {
    return progress === 1;
  }
  if (slotId === "copy.deferred") {
    return input.installation.choice === "defer" && frame >= 56;
  }
  if (slotId === "copy.result" || slotId.endsWith(".count")) {
    return isInstall && frame >= 91;
  }
  return true;
}

function _assertPaintedFrame(
  input: Input,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = fixtures.render(preset, input, source, frame);
  const liveY = _getLiveUtilityY(input, source, frame);
  fixtures.slots(preset, input, source).forEach((slot) => {
    if (!_isSlotMountedAtFrame(input, source, frame, slot.slotId)) {
      return;
    }
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    const pose =
      slot.slotId === "utility.label"
        ? { x: 522, y: liveY + 22 }
        : slot.slotId === "utility.operationLabel"
          ? { x: 522, y: liveY + 76 }
          : undefined;
    assertGeospatialSlotPaint(measured.value, markup, pose);
  });
}

test("plugin capability install painted SVG spans match preflight across install and defer poses", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const figtreeSource = fixtures.theme("figtreeStudio");
  assert.equal(fixtures.report(preset, defaultInput, figtreeSource).ok, true);
  [15, 70, 91, 150].forEach((frame) => {
    _assertPaintedFrame(defaultInput, figtreeSource, frame);
  });

  const deferInput = stockContracts[preset].fixtures[1].input;
  const interSource = fixtures.theme("inter");
  assert.equal(fixtures.report(preset, deferInput, interSource).ok, true);
  [24, 90, 150].forEach((frame) => {
    _assertPaintedFrame(deferInput, interSource, frame);
  });
});

test("plugin capability install admits and paints all twelve primary face and weight instances", () => {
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

test("plugin capability install rejects missing glyphs under curated faces while keeping Classic admission", () => {
  const missingGlyph: Input = {
    ...stockContracts[preset].defaultInput,
    records: stockContracts[preset].defaultInput.records.map(
      (record, index) => {
        return index === 0 ? { ...record, id: "demo-1 界" } : record;
      },
    ),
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
        issue.slotId === "records.0.id" &&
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
