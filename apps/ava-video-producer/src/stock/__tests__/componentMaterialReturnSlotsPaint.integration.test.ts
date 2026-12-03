/** Component Material Return SVG paint parity and timeline agreement. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { DEFAULT_INPUT } from "../presets/ComponentMaterialReturn/ComponentMaterialReturn.fixtures";
import { getMaterialTimelineFromTheme } from "../presets/ComponentMaterialReturn/ComponentMaterialReturnTextGeometry";
import { getMaterialPlacementFromInputAndFrame } from "../presets/ComponentMaterialReturn/getMaterialPlacementFromInputAndFrame";
import { getOperatorGripFromInputAndFrame } from "../presets/ComponentMaterialReturn/getOperatorGripFromInputAndFrame";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/ComponentMaterialReturn/ComponentMaterialReturn.schema";

const PRESET = "component-material-return";
const APPLIANCE_DEFAULT: Input = {
  ...DEFAULT_INPUT,
  assemblyShape: "appliance",
};
const PRIMARY_INSTANCES = ["figtreeStudio", "inter", "jetbrainsMono"].flatMap(
  (font) => {
    return [400, 500, 600, 700].map((weight) => {
      return { font, weight };
    });
  },
);

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
  liveParts?: ReadonlyMap<string, Readonly<{ x: number; y: number }>>,
): void {
  const markup = harness.render(PRESET, input, source, frame);
  harness.slots(PRESET, input, source).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    assertGeospatialSlotPaint(
      measured.value,
      markup,
      liveParts?.get(slot.slotId),
    );
  });
}

test("component-material-return paints identical spans to preflight across all 12 curated instances", () => {
  PRIMARY_INSTANCES.forEach(({ font, weight }) => {
    const source = harness.patchDataText({ font, weight });
    const checked = harness.report(PRESET, APPLIANCE_DEFAULT, source);
    assert.equal(checked.ok, true, `${font}@${weight}`);
    _assertPaintedFrame(APPLIANCE_DEFAULT, source, 150);
  });
});

test("component-material-return pure timeline agrees with makeVideoMotionFromTokens and live paint", () => {
  const source = harness.patchDataText({ font: "figtreeStudio", weight: 400 });
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const timeline = getMaterialTimelineFromTheme(APPLIANCE_DEFAULT, resolved);
  [0, 38, 41, 70, 73, 150].forEach((frame) => {
    const grip = getOperatorGripFromInputAndFrame({
      input: APPLIANCE_DEFAULT,
      frame,
      motion,
    });
    assert.ok(
      Math.abs(grip.x - timeline[frame].operatorX) < 1e-3,
      `opX@${frame}`,
    );
    assert.ok(
      Math.abs(grip.y - timeline[frame].operatorY) < 1e-3,
      `opY@${frame}`,
    );
    const liveParts = new Map<string, Readonly<{ x: number; y: number }>>();
    timeline[frame].parts.forEach((pure, index) => {
      const live = getMaterialPlacementFromInputAndFrame({
        input: APPLIANCE_DEFAULT,
        index,
        frame,
        motion,
      });
      assert.ok(Math.abs(live.x - pure.x) < 1e-3, `pX@${frame}/${index}`);
      assert.ok(Math.abs(live.y - pure.y) < 1e-3, `pY@${frame}/${index}`);
      liveParts.set(`items.${index}.ordinal`, {
        x: live.x + 4,
        y: live.y + 16,
      });
    });
    _assertPaintedFrame(APPLIANCE_DEFAULT, source, frame, liveParts);
  });
  const hiddenMarkup = harness.render(
    PRESET,
    { ...APPLIANCE_DEFAULT, showMassEquation: false },
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="massEquation"/);
});

test("component-material-return rejects unsupported glyphs on curated faces while Classic admits them", () => {
  const unsupported: Input = {
    ...APPLIANCE_DEFAULT,
    copy: { ...APPLIANCE_DEFAULT.copy, disclaimer: "Material 界" },
  };
  const classic = harness.classic();
  assert.equal(harness.report(PRESET, unsupported, classic).ok, true);
  assert.doesNotThrow(() => {
    return harness.render(PRESET, unsupported, classic, 150);
  });
  const source = harness.theme("figtreeStudio");
  const checked = harness.report(PRESET, unsupported, source);
  assert.equal(checked.ok, false);
  assert.deepEqual(
    checked.issues.map((issue) => {
      return `${issue.slotId}:${issue.reason}`;
    }),
    ["copy.disclaimer:unsupported-sequence"],
  );
  assert.throws(() => {
    return harness.renderDirect(PRESET, unsupported, source, 150);
  }, /copy\.disclaimer/);
});
