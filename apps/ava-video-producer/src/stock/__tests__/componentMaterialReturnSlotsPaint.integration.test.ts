/** Component Material Return SVG paint parity and timeline agreement. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { DEFAULT_INPUT } from "../presets/ComponentMaterialReturn/ComponentMaterialReturn.fixtures";
import { getMaterialTimelineFromTheme } from "../presets/ComponentMaterialReturn/ComponentMaterialReturnTextGeometry";
import { getMaterialPlacementFromInputAndFrame } from "../presets/ComponentMaterialReturn/getMaterialPlacementFromInputAndFrame";
import { getOperatorGripFromInputAndFrame } from "../presets/ComponentMaterialReturn/getOperatorGripFromInputAndFrame";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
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

test("component-material-return paints identical spans to preflight across all 12 curated instances", () => {
  PRIMARY_INSTANCES.forEach(({ font, weight }) => {
    const source = harness.patchDataText({ font, weight });
    const checked = harness.report(PRESET, APPLIANCE_DEFAULT, source);
    assert.equal(checked.ok, true, `${font}@${weight}`);
    const markup = harness.render(PRESET, APPLIANCE_DEFAULT, source, 150);
    harness.slots(PRESET, APPLIANCE_DEFAULT, source).forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    });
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
      Math.abs(grip.x - timeline[frame].operatorX) < 1e-5,
      `opX@${frame}`,
    );
    assert.ok(
      Math.abs(grip.y - timeline[frame].operatorY) < 1e-5,
      `opY@${frame}`,
    );
    timeline[frame].parts.forEach((pure, index) => {
      const live = getMaterialPlacementFromInputAndFrame({
        input: APPLIANCE_DEFAULT,
        index,
        frame,
        motion,
      });
      assert.ok(Math.abs(live.x - pure.x) < 1e-5, `pX@${frame}/${index}`);
      assert.ok(Math.abs(live.y - pure.y) < 1e-5, `pY@${frame}/${index}`);
    });
    const markup = harness.render(PRESET, APPLIANCE_DEFAULT, source, frame);
    harness.slots(PRESET, APPLIANCE_DEFAULT, source).forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      const match = slot.slotId.match(/^items\.(\d+)\.ordinal$/);
      const pose = match
        ? {
            x: timeline[frame].parts[Number(match[1])].x + 4,
            y: timeline[frame].parts[Number(match[1])].y + 16,
          }
        : undefined;
      assertGeospatialSlotPaint(measured.value, markup, pose);
    });
  });
});

test("component-material-return rejects unsupported glyphs on curated faces while Classic admits them", () => {
  const unsupported: Input = {
    ...APPLIANCE_DEFAULT,
    copy: { ...APPLIANCE_DEFAULT.copy, disclaimer: "Material 界" },
  };
  assert.equal(
    harness.report(PRESET, unsupported, DEFAULT_VIDEO_THEME_SOURCE).ok,
    true,
  );
  const checked = harness.report(
    PRESET,
    unsupported,
    harness.patchDataText({ font: "figtreeStudio", weight: 400 }),
  );
  assert.equal(checked.ok, false);
  assert.ok(
    checked.issues.some((issue) => {
      return (
        issue.slotId === "copy.disclaimer" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
});
