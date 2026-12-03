/** GIS Layer Intersection Tally checked SVG paint parity across poses. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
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
  SupportAllocationAlignmentGisFixtures.slots(
    PRESET,
    minimumInput,
    theme,
  ).forEach((slot) => {
    const measured = getStockTextLayoutFromSlot(slot);
    assert.equal(measured.ok, true, slot.slotId);
    const isBadge = slot.slotId.endsWith(".badge");
    assertGeospatialSlotPaint(
      measured.value,
      markup,
      isBadge ? { x: 0, y: 4 } : undefined,
    );
  });
});

test("animated household badge transform matches makeVideoMotionFromTokens and pure timeline within 1e-3", () => {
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
  assert.ok(Math.abs(liveX - pureBadge.x) < 1e-3);
  assert.ok(Math.abs(liveY - pureBadge.y) < 1e-3);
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
  assert.ok(Math.abs(translated.x - liveX) < 1e-3);
  assert.ok(Math.abs(translated.y - liveY) < 1e-3);
  const badgeSlot = SupportAllocationAlignmentGisFixtures.slots(
    PRESET,
    minimumInput,
    source,
  ).find(propEq("slotId", "households.1.badge"));
  assert.ok(badgeSlot);
  const measured = getStockTextLayoutFromSlot(badgeSlot);
  assert.equal(measured.ok, true);
  assertGeospatialSlotPaint(measured.value, markup, { x: 0, y: 4 });
});

test("classic theme render preserves native GIS markers and omits generic data-text-slot markers", () => {
  const classic = SupportAllocationAlignmentGisFixtures.classic();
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
