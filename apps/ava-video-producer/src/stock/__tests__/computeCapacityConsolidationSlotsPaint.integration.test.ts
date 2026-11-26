/** Compute Capacity Consolidation SVG paint parity and timeline agreement. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { fixtures } from "../presets/ComputeCapacityConsolidation/ComputeCapacityConsolidation.fixtures";
import { getComputeTimelineFromTheme } from "../presets/ComputeCapacityConsolidation/ComputeCapacityConsolidationTextGeometry";
import { getJobPlacementFromPlanAndFrame } from "../presets/ComputeCapacityConsolidation/getJobPlacementFromPlanAndFrame";
import { makeJobTransfersFromInput } from "../presets/ComputeCapacityConsolidation/makeJobTransfersFromInput";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { Input } from "../presets/ComputeCapacityConsolidation/ComputeCapacityConsolidation.schema";

const PRESET = "compute-capacity-consolidation";
const SWAP_INPUT: Input = fixtures[4].input;

const PRIMARY_INSTANCES = ["figtreeStudio", "inter", "jetbrainsMono"].flatMap(
  (font) => {
    return [400, 500, 600, 700].map((weight) => {
      return { font, weight };
    });
  },
);

function _isMountedAtFrame(slotId: string, frame: number): boolean {
  if (slotId === "copy.before") {
    return frame < 108;
  }
  if (slotId === "copy.after") {
    return frame >= 108;
  }
  return true;
}

test("compute-capacity-consolidation paints identical spans to preflight across all 12 curated instances", () => {
  PRIMARY_INSTANCES.forEach(({ font, weight }) => {
    const source = harness.patchDataText({ font, weight });
    const checked = harness.report(PRESET, SWAP_INPUT, source);
    assert.equal(checked.ok, true, `${font}@${weight}`);
    const markup = harness.render(PRESET, SWAP_INPUT, source, 150);
    harness
      .slots(PRESET, SWAP_INPUT, source)
      .filter((slot) => {
        return _isMountedAtFrame(slot.slotId, 150);
      })
      .forEach((slot) => {
        const measured = getStockTextLayoutFromSlot(slot);
        assert.equal(measured.ok, true, slot.slotId);
        assertGeospatialSlotPaint(measured.value, markup);
      });
  });
});

test("compute-capacity-consolidation pure timeline agrees with makeVideoMotionFromTokens and live paint", () => {
  const source = harness.patchDataText({ font: "figtreeStudio", weight: 400 });
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const plan = makeJobTransfersFromInput(SWAP_INPUT);
  const timeline = getComputeTimelineFromTheme(SWAP_INPUT, resolved, plan);
  [0, 42, 65, 90, 150].forEach((frame) => {
    timeline[frame].jobs.forEach((pure, index) => {
      const live = getJobPlacementFromPlanAndFrame({
        plan,
        index,
        frame,
        motion,
      });
      assert.ok(Math.abs(live.x - pure.x) < 1e-5, `x@${frame}/${index}`);
      assert.ok(Math.abs(live.y - pure.y) < 1e-5, `y@${frame}/${index}`);
    });
    const markup = harness.render(PRESET, SWAP_INPUT, source, frame);
    harness
      .slots(PRESET, SWAP_INPUT, source)
      .filter((slot) => {
        return _isMountedAtFrame(slot.slotId, frame);
      })
      .forEach((slot) => {
        const measured = getStockTextLayoutFromSlot(slot);
        assert.equal(measured.ok, true, slot.slotId);
        assertGeospatialSlotPaint(measured.value, markup);
      });
  });
});

test("compute-capacity-consolidation rejects unsupported glyphs on curated faces while Classic admits them", () => {
  const unsupported: Input = {
    ...SWAP_INPUT,
    windowLabel: "Window 界",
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
        issue.slotId === "windowLabel" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
});
