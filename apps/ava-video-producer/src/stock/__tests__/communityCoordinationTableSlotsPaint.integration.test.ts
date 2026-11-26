/** Community Coordination Table SVG paint parity and timeline agreement. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { DEFAULT_INPUT } from "../presets/CommunityCoordinationTable/CommunityCoordinationTable.fixtures";
import { getCoordinationTimelineFromTheme } from "../presets/CommunityCoordinationTable/CommunityCoordinationTableTextGeometry";
import { getTeamMarkerPoseFromInputAndFrame } from "../presets/CommunityCoordinationTable/getTeamMarkerPoseFromInputAndFrame";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const PRESET = "community-coordination-table";

const PRIMARY_INSTANCES = ["figtreeStudio", "inter", "jetbrainsMono"].flatMap(
  (font) => {
    return [400, 500, 600, 700].map((weight) => {
      return { font, weight };
    });
  },
);

function _isMountedAtFrame(slotId: string, frame: number): boolean {
  if (slotId === "planLabels.initial") {
    return frame < 108;
  }
  if (slotId === "planLabels.agreed" || slotId.startsWith("openRequests.")) {
    return frame >= 108;
  }
  if (slotId === "teams.1.initialAssignmentKey") {
    return frame < 108;
  }
  if (slotId === "teams.1.assignmentKey") {
    return frame >= 108;
  }
  return true;
}

test("community-coordination-table paints identical spans to preflight across all 12 curated instances", () => {
  PRIMARY_INSTANCES.forEach(({ font, weight }) => {
    const source = harness.patchDataText({ font, weight });
    const checked = harness.report(PRESET, DEFAULT_INPUT, source);
    assert.equal(checked.ok, true, `${font}@${weight}`);
    const markup = harness.render(PRESET, DEFAULT_INPUT, source, 150);
    harness
      .slots(PRESET, DEFAULT_INPUT, source)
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

test("community-coordination-table pure timeline agrees with makeVideoMotionFromTokens and live paint", () => {
  const source = harness.patchDataText({ font: "figtreeStudio", weight: 400 });
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const timeline = getCoordinationTimelineFromTheme(DEFAULT_INPUT, resolved);
  [0, 30, 50, 70, 94, 150].forEach((frame) => {
    DEFAULT_INPUT.teams.forEach((_team, index) => {
      const livePose = getTeamMarkerPoseFromInputAndFrame({
        input: DEFAULT_INPUT,
        index,
        frame,
        motion,
      });
      const purePose = timeline[frame].markers[index];
      assert.ok(Math.abs(livePose.x - purePose.x) < 1e-5, `${frame}/${index}x`);
      assert.ok(Math.abs(livePose.y - purePose.y) < 1e-5, `${frame}/${index}y`);
    });
    const markup = harness.render(PRESET, DEFAULT_INPUT, source, frame);
    harness
      .slots(PRESET, DEFAULT_INPUT, source)
      .filter((slot) => {
        return _isMountedAtFrame(slot.slotId, frame);
      })
      .forEach((slot) => {
        const measured = getStockTextLayoutFromSlot(slot);
        assert.equal(measured.ok, true, slot.slotId);
        const pose =
          slot.slotId === "teams.1.ordinal"
            ? {
                x: timeline[frame].markers[1].x,
                y: timeline[frame].markers[1].y + 3,
              }
            : undefined;
        assertGeospatialSlotPaint(measured.value, markup, pose);
      });
  });
});

test("community-coordination-table rejects unsupported glyphs on curated faces while Classic admits them", () => {
  const unsupported = {
    ...DEFAULT_INPUT,
    communityLabel: "Community 界",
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
        issue.slotId === "communityLabel" &&
        issue.reason === "unsupported-sequence"
      );
    }),
  );
});
