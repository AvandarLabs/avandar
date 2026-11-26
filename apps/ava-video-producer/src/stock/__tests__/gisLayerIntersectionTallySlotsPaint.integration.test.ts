import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemePresets } from "../../videoTheme/VideoThemePresets/VideoThemePresets";
import {
  DEFAULT_INPUT,
  minimumInput,
} from "../presets/GisLayerIntersectionTally/GisLayerIntersectionTally.fixtures";
import { getGisTimelineFromTheme } from "../presets/GisLayerIntersectionTally/GisLayerIntersectionTallyTextGeometry";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SupportAllocationAlignmentGisFixtures } from "./SupportAllocationAlignmentGisFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const PRESET = "gis-layer-intersection-tally" as const;

function _makeSlowThemeSource(): VideoThemeSource {
  return SupportAllocationAlignmentGisFixtures.patchTheme({
    font: "figtreeStudio",
    patch: {
      other: {
        video: {
          atomic: { tempo: { slow: 0.8 } },
          semantic: { motion: { tempo: "$atomic.tempo.slow" } },
        },
      },
    },
  });
}

function _extractMarkerTranslate(
  markup: string,
  householdId: string,
): { x: number; y: number } {
  const match = markup.match(
    new RegExp(
      `data-household-marker="${householdId}"[^>]*transform="translate\\(([-.\\d]+) ([-.\\d]+)\\)"`,
    ),
  );
  assert.ok(match, `missing marker transform for ${householdId}`);
  return { x: Number(match[1]), y: Number(match[2]) };
}

test("settled minimum GIS slots paint exact generic tspan coordinates", () => {
  const theme = SupportAllocationAlignmentGisFixtures.theme("figtreeStudio");
  const report = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    minimumInput,
    theme,
  );
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const markup = SupportAllocationAlignmentGisFixtures.render(
    PRESET,
    minimumInput,
    theme,
    150,
  );
  report.measured.forEach((measured) => {
    const isBadge = measured.slot.slotId.endsWith(".badge");
    assertGeospatialSlotPaint(
      measured,
      markup,
      isBadge ? { x: 0, y: 4 } : undefined,
    );
  });
});

test("animated household badge transform matches makeVideoMotionFromTokens and pure timeline within 1e-5", () => {
  const source = _makeSlowThemeSource();
  const theme = makeResolvedVideoThemeFromSource(source);
  const frame = 96;
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const liveProgress = motion.ramp(
    frame,
    84,
    motion.scale(24),
    motion.travel.easing,
  );
  const liveX = 237 + (580 - 237) * liveProgress;
  const liveY = 205 + (202 - 205) * liveProgress;
  const pureBadge = getGisTimelineFromTheme(minimumInput, theme)[frame]
    .badges[1];
  assert.ok(Math.abs(liveX - pureBadge.x) < 1e-5);
  assert.ok(Math.abs(liveY - pureBadge.y) < 1e-5);
  const report = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    minimumInput,
    source,
  );
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const markup = SupportAllocationAlignmentGisFixtures.render(
    PRESET,
    minimumInput,
    source,
    frame,
  );
  const translated = _extractMarkerTranslate(markup, "h2");
  assert.ok(Math.abs(translated.x - liveX) < 1e-5);
  assert.ok(Math.abs(translated.y - liveY) < 1e-5);
  const badgeMeasured = report.measured.find((entry) => {
    return entry.slot.slotId === "households.1.badge";
  });
  assert.ok(badgeMeasured);
  assertGeospatialSlotPaint(badgeMeasured, markup, { x: 0, y: 4 });
});

test("classic theme render preserves native GIS markers and omits generic data-text-slot markers", () => {
  const classic = VideoThemePresets.getSourceById("classic");
  const markup = SupportAllocationAlignmentGisFixtures.render(
    PRESET,
    DEFAULT_INPUT,
    classic,
    150,
  );
  assert.match(markup, /data-counting-bracket="true"/);
  assert.match(markup, /data-selected-household="h2"/);
  assert.match(markup, /data-selected-quantity="3" data-total-quantity="8"/);
  assert.doesNotMatch(markup, /data-text-slot=/);
});
