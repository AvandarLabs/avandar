/** Contact Window Overlap SVG paint parity and timeline agreement. */

import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { fixtures } from "../presets/ContactWindowOverlap/ContactWindowOverlap.fixtures";
import { getContactTimelineFromTheme } from "../presets/ContactWindowOverlap/ContactWindowOverlapTextGeometry";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import type { Input } from "../presets/ContactWindowOverlap/ContactWindowOverlap.schema";

const PRESET = "contact-window-overlap";
const CHANGED_INPUT: Input = fixtures[3].input;

const PRIMARY_INSTANCES = ["figtreeStudio", "inter", "jetbrainsMono"].flatMap(
  (font) => {
    return [400, 500, 600, 700].map((weight) => {
      return { font, weight };
    });
  },
);

test("contact-window-overlap paints identical spans to preflight across all 12 curated instances", () => {
  PRIMARY_INSTANCES.forEach(({ font, weight }) => {
    const source = harness.patchDataText({ font, weight });
    const checked = harness.report(PRESET, CHANGED_INPUT, source);
    assert.equal(checked.ok, true, `${font}@${weight}`);
    const markup = harness.render(PRESET, CHANGED_INPUT, source, 150);
    harness.slots(PRESET, CHANGED_INPUT, source).forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    });
  });
});

test("contact-window-overlap pure timeline agrees with makeVideoMotionFromTokens and live paint", () => {
  const source = harness.patchDataText({ font: "figtreeStudio", weight: 400 });
  const resolved = makeResolvedVideoThemeFromSource(source);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  const timeline = getContactTimelineFromTheme(CHANGED_INPUT, resolved);
  [0, 20, 48, 72, 110, 150].forEach((frame) => {
    const pure = timeline[frame];
    const liveStencilY = Motion.mix({
      t: motion.ramp(frame, 36, motion.scale(60), motion.travel.easing),
      from: 85,
      to: 195,
    });
    assert.ok(Math.abs(liveStencilY - pure.stencilY) < 1e-5, `y@${frame}`);
    assert.equal(pure.stencilVisible, motion.reveal(frame, 36) > 0);
    assert.equal(
      pure.ledgerVisible,
      motion.ramp(frame, 116, motion.scale(10)) > 0,
    );
    CHANGED_INPUT.records.forEach((_record, index) => {
      const step = motion.scaleStagger(2);
      assert.equal(
        pure.ribbonVisible[index],
        motion.reveal(frame, 12 + index * step) > 0,
      );
      assert.equal(
        pure.overlapVisible[index],
        motion.ramp(frame, 96 + index * step, motion.scale(10)) > 0,
      );
    });
    const markup = harness.render(PRESET, CHANGED_INPUT, source, frame);
    harness.slots(PRESET, CHANGED_INPUT, source).forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    });
  });
});

test("contact-window-overlap rejects unsupported glyphs on curated faces while Classic admits them", () => {
  const unsupported: Input = {
    ...CHANGED_INPUT,
    sceneLabel: "Example 界",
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
        issue.slotId === "sceneLabel" && issue.reason === "unsupported-sequence"
      );
    }),
  );
});
