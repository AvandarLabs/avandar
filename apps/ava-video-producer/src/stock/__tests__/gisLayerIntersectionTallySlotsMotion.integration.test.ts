/** GIS Layer Intersection Tally motion easing and tempo timeline checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { minimumInput } from "../presets/GisLayerIntersectionTally/GisLayerIntersectionTally.fixtures";
import { getGisTimelineFromTheme } from "../presets/GisLayerIntersectionTally/GisLayerIntersectionTallyTextGeometry";
import { SupportAllocationAlignmentGisFixtures } from "./SupportAllocationAlignmentGisFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const PRESET = "gis-layer-intersection-tally" as const;

function _patchOvershoot(
  kinds: ReadonlyArray<"travel" | "entrance" | "reveal" | "exit">,
): VideoThemeSource {
  const overrides = Object.fromEntries(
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
            motion: { easingProfile: "authored", ...overrides },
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

function _assertMotionRejected(
  report: ReturnType<typeof SupportAllocationAlignmentGisFixtures.report>,
  slotIds: readonly string[],
  field: string,
): void {
  assert.equal(report.ok, false);
  slotIds.forEach((slotId) => {
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === slotId &&
          issue.reason === "unsupported-geometry" &&
          issue.field === field
        );
      }),
      `expected ${field} rejection on ${slotId}`,
    );
  });
}

test("uncertified travel and reveal easings reject GIS motion-bounded slots", () => {
  const travelReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    minimumInput,
    _patchOvershoot(["travel"]),
  );
  _assertMotionRejected(
    travelReport,
    [
      "copy.context",
      "copy.intersection",
      "households.1.badge",
      "households.0.label",
      "layers.0.label",
      "copy.selected",
      "tally.ratio",
      "copy.members",
    ],
    "motion.travel.easing",
  );
  const revealReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    minimumInput,
    _patchOvershoot(["reveal"]),
  );
  _assertMotionRejected(
    revealReport,
    [
      "copy.context",
      "copy.intersection",
      "layers.0.label",
      "copy.selected",
      "tally.ratio",
      "copy.members",
    ],
    "motion.reveal.easing",
  );
});

test("unused entrance and exit easings do not reject GIS slots", () => {
  const unusedReport = SupportAllocationAlignmentGisFixtures.report(
    PRESET,
    minimumInput,
    _patchOvershoot(["entrance", "exit"]),
  );
  assert.equal(unusedReport.ok, true, JSON.stringify(unusedReport.issues));
});

test("pure GIS timeline tracks tempo-scaled registration, reveal, and selected badge lift", () => {
  const fastTimeline = getGisTimelineFromTheme(
    minimumInput,
    makeResolvedVideoThemeFromSource(
      SupportAllocationAlignmentGisFixtures.theme(),
    ),
  );
  const slowTimeline = getGisTimelineFromTheme(
    minimumInput,
    makeResolvedVideoThemeFromSource(_patchTempo(0.8)),
  );
  assert.equal(fastTimeline.length, 180);
  assert.equal(fastTimeline[36].registration, 0);
  assert.equal(fastTimeline[72].registration, 1);
  assert.ok(slowTimeline[72].registration < 1);
  assert.equal(fastTimeline[72].reveal, 0);
  assert.equal(fastTimeline[108].reveal, 1);
  assert.equal(fastTimeline[84].badges[1].x, 237);
  assert.equal(fastTimeline[108].badges[1].x, 580);
  assert.ok(slowTimeline[108].badges[1].x < 580);
});
