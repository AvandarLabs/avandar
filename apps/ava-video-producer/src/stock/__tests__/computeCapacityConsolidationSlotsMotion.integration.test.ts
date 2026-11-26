/** Compute Capacity Consolidation motion easing, tempo, and sketch guards. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSchemas } from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ComputeCapacityConsolidation/ComputeCapacityConsolidation.fixtures";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import type { Input } from "../presets/ComputeCapacityConsolidation/ComputeCapacityConsolidation.schema";

const PRESET = "compute-capacity-consolidation";
const SWAP_INPUT: Input = fixtures[4].input;
const UNCHANGED_INPUT: Input = fixtures[5].input;

test("compute-capacity-consolidation rejects overshooting travel easing on motion-coupled slots", () => {
  const source = harness.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.2, -0.4, 0.8, 1.4] } },
          semantic: {
            motion: {
              easingProfile: "authored",
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
  const checked = harness.report(PRESET, SWAP_INPUT, source);
  assert.equal(checked.ok, false);
  assert.ok(
    checked.issues.some((issue) => {
      return (
        issue.slotId === "hosts.0.capacity" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(
    checked.issues.some((issue) => {
      return issue.slotId === "copy.disclaimer";
    }),
    false,
  );
});

test("compute-capacity-consolidation stays valid across slow and fast tempo extremes", () => {
  [0.8, 1.5].forEach((tempo) => {
    const source = harness.patchTheme({
      patch: { other: { video: { semantic: { motion: { tempo } } } } },
    });
    assert.equal(harness.report(PRESET, SWAP_INPUT, source).ok, true);
  });
});

test("compute-capacity-consolidation attributes sketch.box only to host-bay slots", () => {
  const roughBox = harness.report(
    PRESET,
    SWAP_INPUT,
    harness.patchTheme({
      patch: {
        other: { video: { semantic: { sketch: { box: { roughness: 0.6 } } } } },
      },
    }),
  );
  assert.equal(roughBox.ok, false);
  assert.ok(
    roughBox.issues.some((issue) => {
      return (
        issue.slotId === "hosts.0.capacity" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(
    roughBox.issues.some((issue) => {
      return issue.slotId === "windowLabel" || issue.slotId === "jobs.0.label";
    }),
    false,
  );
});

test("compute-capacity-consolidation attributes sketch.shape only when capacity guides are enabled", () => {
  const roughShape = harness.patchTheme({
    patch: {
      other: { video: { semantic: { sketch: { shape: { roughness: 0.6 } } } } },
    },
  });
  const withGuides = harness.report(PRESET, SWAP_INPUT, roughShape);
  assert.equal(withGuides.ok, false);
  assert.ok(
    withGuides.issues.some((issue) => {
      return (
        issue.slotId === "hosts.0.capacity" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(harness.report(PRESET, UNCHANGED_INPUT, roughShape).ok, true);
});

test("compute-capacity-consolidation admits extreme Classic overrides without rejection", () => {
  const extremeClassic = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "compute-extreme-classic",
    label: "Compute Extreme Classic",
    extends: "classic",
    other: {
      video: {
        atomic: { multiplier: { extreme: 3 } },
        semantic: {
          sketch: { box: { roughness: 1 }, shape: { roughness: 1 } },
          stroke: { scale: "$atomic.multiplier.extreme" },
        },
      },
    },
  });
  const source = VideoThemeSnapshots.toSource({
    snapshot: {
      themeId: extremeClassic.id,
      patches: [],
      documents: [extremeClassic],
    },
    overrideIds: [],
  });
  assert.equal(
    makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE).id,
    "classic",
  );
  assert.equal(harness.report(PRESET, DEFAULT_INPUT, source).ok, true);
});
