/** Charge Reference Alignment checked SVG paint parity across poses. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
} from "../presets/ChargeReferenceAlignment/ChargeReferenceAlignment.fixtures";
import { getChargeTimelineFromTheme } from "../presets/ChargeReferenceAlignment/ChargeReferenceAlignmentTextGeometry";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";
import { SupportAllocationAlignmentGisFixtures } from "./SupportAllocationAlignmentGisFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const PRESET = "charge-reference-alignment" as const;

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

test("settled charge-reference-alignment slots paint exact generic tspan coordinates for matched and unmatched inputs", () => {
  const theme = SupportAllocationAlignmentGisFixtures.theme("figtreeStudio");
  [DEFAULT_INPUT, CHANGED_INPUT].forEach((input) => {
    const report = SupportAllocationAlignmentGisFixtures.report(
      PRESET,
      input,
      theme,
    );
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    const markup = SupportAllocationAlignmentGisFixtures.render(
      PRESET,
      input,
      theme,
      150,
    );
    SupportAllocationAlignmentGisFixtures.slots(PRESET, input, theme).forEach(
      (slot) => {
        const measured = getStockTextLayoutFromSlot(slot);
        assert.equal(measured.ok, true, slot.slotId);
        assertGeospatialSlotPaint(measured.value, markup);
      },
    );
  });
});

test("animated reference literal slots match makeVideoMotionFromTokens and agree with pure timeline within 1e-3", () => {
  const source = _makeSlowThemeSource();
  const theme = makeResolvedVideoThemeFromSource(source);
  const frame = 35;
  const motion = makeVideoMotionFromTokens(theme.semantic.motion);
  const liveRegistration = motion.ramp(
    frame,
    12,
    motion.scale(58),
    motion.travel.easing,
  );
  const liveReferenceY = 130 + 15 + (0 - 15) * liveRegistration;
  const pureReferenceY = getChargeTimelineFromTheme(DEFAULT_INPUT, theme)[frame]
    .rows[0].referenceY;
  assert.ok(Math.abs(liveReferenceY - pureReferenceY) < 1e-3);
  const report = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    DEFAULT_INPUT,
    source,
  );
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const markup = SupportAllocationAlignmentGisFixtures.render(
    PRESET,
    DEFAULT_INPUT,
    source,
    frame,
  );
  const referenceSlot = SupportAllocationAlignmentGisFixtures.slots(
    PRESET,
    DEFAULT_INPUT,
    source,
  ).find(propEq("slotId", "reference.procedureCode"));
  assert.ok(referenceSlot);
  const measured = getStockTextLayoutFromSlot(referenceSlot);
  assert.equal(measured.ok, true);
  assertGeospatialSlotPaint(measured.value, markup, {
    x: 610,
    y: liveReferenceY + 13,
  });
});

test("classic theme render preserves native literal data and omits generic data-text-slot markers", () => {
  const classic = SupportAllocationAlignmentGisFixtures.classic();
  const markup = SupportAllocationAlignmentGisFixtures.render(
    PRESET,
    DEFAULT_INPUT,
    classic,
    150,
  );
  assert.match(markup, /data-comparison-matched="true"/);
  assert.match(markup, /data-literal-value="DEMO-P1"/);
  assert.match(markup, /data-difference-minor="2400"/);
  assert.doesNotMatch(markup, /data-text-slot=/);
});
