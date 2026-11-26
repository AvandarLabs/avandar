/** Contact Window Overlap motion easing, tempo, and sketch guards. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSchemas } from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ContactWindowOverlap/ContactWindowOverlap.fixtures";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import type { Input } from "../presets/ContactWindowOverlap/ContactWindowOverlap.schema";

const PRESET = "contact-window-overlap";
const CHANGED_INPUT: Input = fixtures[3].input;

test("contact-window-overlap rejects overshooting travel easing on stencil-coupled slots", () => {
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
  const checked = harness.report(PRESET, CHANGED_INPUT, source);
  assert.equal(checked.ok, false);
  assert.ok(
    checked.issues.some((issue) => {
      return (
        issue.slotId === "investigationWindow.label" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(
    checked.issues.some((issue) => {
      return issue.slotId === "copy.qualifier";
    }),
    false,
  );
});

test("contact-window-overlap stays valid across slow and fast tempo extremes", () => {
  [0.8, 1.5].forEach((tempo) => {
    const source = harness.patchTheme({
      patch: { other: { video: { semantic: { motion: { tempo } } } } },
    });
    assert.equal(harness.report(PRESET, CHANGED_INPUT, source).ok, true);
  });
});

test("contact-window-overlap attributes sketch.box only to stencil-adjacent slots", () => {
  const roughBox = harness.report(
    PRESET,
    CHANGED_INPUT,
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
        issue.slotId === "investigationWindow.label" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(
    roughBox.issues.some((issue) => {
      return issue.slotId === "sceneLabel" || issue.slotId === "copy.qualifier";
    }),
    false,
  );
});

test("contact-window-overlap attributes sketch.shape only to axis-adjacent slots", () => {
  const roughShape = harness.report(
    PRESET,
    CHANGED_INPUT,
    harness.patchTheme({
      patch: {
        other: {
          video: { semantic: { sketch: { shape: { roughness: 0.6 } } } },
        },
      },
    }),
  );
  assert.equal(roughShape.ok, false);
  assert.ok(
    roughShape.issues.some((issue) => {
      return (
        issue.slotId === "axis.unitLabel" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.ok(
    roughShape.issues.some((issue) => {
      return (
        issue.slotId === "axis.start" && issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(
    roughShape.issues.some((issue) => {
      return issue.slotId === "sceneLabel" || issue.slotId === "copy.qualifier";
    }),
    false,
  );
});

test("contact-window-overlap admits extreme Classic overrides without rejection", () => {
  const extremeClassic = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "contact-extreme-classic",
    label: "Contact Extreme Classic",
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
