/** Charge Reference Alignment motion easing and tempo timeline checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_INPUT } from "../presets/ChargeReferenceAlignment/ChargeReferenceAlignment.fixtures";
import { getChargeTimelineFromTheme } from "../presets/ChargeReferenceAlignment/ChargeReferenceAlignmentTextGeometry";
import { SupportAllocationAlignmentGisFixtures } from "./SupportAllocationAlignmentGisFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const PRESET = "charge-reference-alignment" as const;

function _patchOvershoot(
  kinds: ReadonlyArray<"travel" | "entrance" | "reveal" | "exit">,
): VideoThemeSource {
  const motionOverrides = Object.fromEntries(
    kinds.map((kind) => {
      return [kind, { easing: "$atomic.easing.overshoot" }];
    }),
  );
  return SupportAllocationAlignmentGisFixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
          semantic: {
            motion: {
              easingProfile: "authored",
              ...motionOverrides,
            },
          },
        },
      },
    },
  });
}

function _patchTempo(tempo: number): VideoThemeSource {
  return SupportAllocationAlignmentGisFixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { tempo: { selected: tempo } },
          semantic: { motion: { tempo: "$atomic.tempo.selected" } },
        },
      },
    },
  });
}

test("uncertified travel easing rejects motion-bounded slots", () => {
  const travelReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    DEFAULT_INPUT,
    _patchOvershoot(["travel"]),
  );
  assert.equal(travelReport.ok, false);
  [
    "reference.procedureCode",
    "rulers.0.amount",
    "copy.matched",
    "copy.difference",
    "copy.review",
    "copy.example",
  ].forEach((slotId) => {
    assert.ok(
      travelReport.issues.some((issue) => {
        return (
          issue.slotId === slotId &&
          issue.reason === "unsupported-geometry" &&
          issue.field === "motion.travel.easing"
        );
      }),
      `expected unsupported-geometry on ${slotId}`,
    );
  });
});

test("unused motion easing kinds do not reject charge-reference-alignment slots", () => {
  const unusedReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    DEFAULT_INPUT,
    _patchOvershoot(["entrance", "reveal", "exit"]),
  );
  assert.equal(unusedReport.ok, true, JSON.stringify(unusedReport.issues));
});

test("pure charge timeline tracks tempo-scaled registration and ruler progress across all 180 frames", () => {
  const fastTimeline = getChargeTimelineFromTheme(
    DEFAULT_INPUT,
    makeResolvedVideoThemeFromSource(
      SupportAllocationAlignmentGisFixtures.theme(),
    ),
  );
  const slowTimeline = getChargeTimelineFromTheme(
    DEFAULT_INPUT,
    makeResolvedVideoThemeFromSource(_patchTempo(0.8)),
  );
  assert.equal(fastTimeline.length, 180);
  assert.equal(slowTimeline.length, 180);
  assert.equal(fastTimeline[12].registration, 0);
  assert.equal(fastTimeline[70].registration, 1);
  assert.ok(slowTimeline[70].registration < 1);
  assert.equal(fastTimeline[12].rows[0].referenceY, 145);
  assert.equal(fastTimeline[70].rows[0].referenceY, 130);
  assert.ok(slowTimeline[70].rows[0].referenceY > 130);
  assert.equal(fastTimeline[71].rulerProgress, 0);
  assert.equal(fastTimeline[125].rulerProgress, 1);
  assert.ok(slowTimeline[125].rulerProgress < 1);
});
