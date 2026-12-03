/** Compute Capacity Consolidation SVG paint parity and timeline agreement. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { fixtures } from "../presets/ComputeCapacityConsolidation/ComputeCapacityConsolidation.fixtures";
import { getComputeTimelineFromTheme } from "../presets/ComputeCapacityConsolidation/ComputeCapacityConsolidationTextGeometry";
import { getJobPlacementFromPlanAndFrame } from "../presets/ComputeCapacityConsolidation/getJobPlacementFromPlanAndFrame";
import { makeJobTransfersFromInput } from "../presets/ComputeCapacityConsolidation/makeJobTransfersFromInput";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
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

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
): void {
  const markup = harness.render(PRESET, input, source, frame);
  harness
    .slots(PRESET, input, source)
    .filter((slot) => {
      return _isMountedAtFrame(slot.slotId, frame);
    })
    .forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    });
}

test("compute-capacity-consolidation paints identical spans to preflight across all 12 curated instances", () => {
  PRIMARY_INSTANCES.forEach(({ font, weight }) => {
    const source = harness.patchDataText({ font, weight });
    const checked = harness.report(PRESET, SWAP_INPUT, source);
    assert.equal(checked.ok, true, `${font}@${weight}`);
    _assertPaintedFrame(SWAP_INPUT, source, 150);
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
      assert.ok(Math.abs(live.x - pure.x) < 1e-3, `x@${frame}/${index}`);
      assert.ok(Math.abs(live.y - pure.y) < 1e-3, `y@${frame}/${index}`);
    });
    _assertPaintedFrame(SWAP_INPUT, source, frame);
  });
  const hiddenMarkup = harness.render(
    PRESET,
    { ...SWAP_INPUT, showCapacityGuides: false },
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-guide=/);
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="hosts\.\d+\.emptyState"/);
});

test("compute-capacity-consolidation rejects unsupported glyphs on curated faces while Classic admits them", () => {
  const unsupported: Input = {
    ...SWAP_INPUT,
    windowLabel: "Window 界",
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
    ["windowLabel:unsupported-sequence"],
  );
  assert.throws(() => {
    return harness.renderDirect(PRESET, unsupported, source, 150);
  }, /windowLabel/);
});
