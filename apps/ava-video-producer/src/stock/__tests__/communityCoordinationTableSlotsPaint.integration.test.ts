/** Community Coordination Table SVG paint parity and timeline agreement. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
} from "../presets/CommunityCoordinationTable/CommunityCoordinationTable.fixtures";
import { getCoordinationTimelineFromTheme } from "../presets/CommunityCoordinationTable/CommunityCoordinationTableTextGeometry";
import { getTeamMarkerPoseFromInputAndFrame } from "../presets/CommunityCoordinationTable/getTeamMarkerPoseFromInputAndFrame";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { Input } from "../presets/CommunityCoordinationTable/CommunityCoordinationTable.schema";

const PRESET = "community-coordination-table";
const PRIMARY_INSTANCES = ["figtreeStudio", "inter", "jetbrainsMono"].flatMap(
  (font) => {
    return [400, 500, 600, 700].map((weight) => {
      return { font, weight };
    });
  },
);

function _isMountedAtFrame(slotId: string, frame: number): boolean {
  if (
    slotId === "planLabels.initial" ||
    slotId === "teams.1.initialAssignmentKey"
  ) {
    return frame < 108;
  }
  if (
    slotId === "planLabels.agreed" ||
    slotId.startsWith("openRequests.") ||
    slotId === "teams.1.assignmentKey"
  ) {
    return frame >= 108;
  }
  return true;
}

function _assertPaintedFrame(
  input: Readonly<Input>,
  source: VideoThemeSource,
  frame: number,
  liveOrdinals?: ReadonlyMap<string, Readonly<{ x: number; y: number }>>,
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
      assertGeospatialSlotPaint(
        measured.value,
        markup,
        liveOrdinals?.get(slot.slotId),
      );
    });
}

test("community-coordination-table paints identical spans to preflight across all 12 curated instances", () => {
  PRIMARY_INSTANCES.forEach(({ font, weight }) => {
    const source = harness.patchDataText({ font, weight });
    const checked = harness.report(PRESET, DEFAULT_INPUT, source);
    assert.equal(checked.ok, true, `${font}@${weight}`);
    _assertPaintedFrame(DEFAULT_INPUT, source, 150);
  });
});

test("community-coordination-table pure timeline agrees with makeVideoMotionFromTokens and live paint", () => {
  const source = harness.patchDataText({ font: "figtreeStudio", weight: 400 });
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const timeline = getCoordinationTimelineFromTheme(DEFAULT_INPUT, resolved);
  [0, 30, 50, 70, 94, 150].forEach((frame) => {
    const liveOrdinals = new Map<string, Readonly<{ x: number; y: number }>>();
    DEFAULT_INPUT.teams.forEach((_team, index) => {
      const livePose = getTeamMarkerPoseFromInputAndFrame({
        input: DEFAULT_INPUT,
        index,
        frame,
        motion,
      });
      const purePose = timeline[frame].markers[index];
      assert.ok(Math.abs(livePose.x - purePose.x) < 1e-3, `${frame}/${index}x`);
      assert.ok(Math.abs(livePose.y - purePose.y) < 1e-3, `${frame}/${index}y`);
      liveOrdinals.set(`teams.${index}.ordinal`, {
        x: livePose.x,
        y: livePose.y + 3,
      });
    });
    _assertPaintedFrame(DEFAULT_INPUT, source, frame, liveOrdinals);
  });
  const hiddenMarkup = harness.render(
    PRESET,
    { ...DEFAULT_INPUT, showUnassignedRequests: false },
    source,
    150,
  );
  assert.doesNotMatch(hiddenMarkup, /data-text-slot="openRequests\./);
});

test("community-coordination-table rejects unsupported glyphs on curated faces while Classic admits them", () => {
  const unsupported: Input = {
    ...DEFAULT_INPUT,
    communityLabel: "Community 界",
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
    ["communityLabel:unsupported-sequence"],
  );
  assert.throws(() => {
    return harness.render(PRESET, unsupported, source, 150);
  }, /communityLabel/);
});

test("CoordinationCheckedKey and CoordinationCheckedLabel throw directly when isolated", () => {
  const source = harness.theme("figtreeStudio");
  assert.deepEqual(
    harness.report(PRESET, CHANGED_INPUT, source).issues.map((issue) => {
      return issue.slotId;
    }),
    ["teams.0.ordinal"],
  );
  assert.throws(() => {
    return harness.renderDirect(PRESET, CHANGED_INPUT, source, 150);
  }, /teams\.0\.ordinal/);

  const labelFail: Input = {
    ...DEFAULT_INPUT,
    communityLabel: "Community 界",
  };
  assert.deepEqual(
    harness.report(PRESET, labelFail, source).issues.map((issue) => {
      return issue.slotId;
    }),
    ["communityLabel"],
  );
  assert.throws(() => {
    return harness.renderDirect(PRESET, labelFail, source, 150);
  }, /communityLabel/);
});
