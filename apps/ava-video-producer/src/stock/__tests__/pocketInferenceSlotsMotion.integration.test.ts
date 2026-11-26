/** Pocket Inference motion easing, tempo, rough sketch, and Classic checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSchemas } from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { DEFAULT_INPUT } from "../presets/PocketInference/PocketInference.fixtures";
import { JournalParameterOfflinePocketFixtures } from "./JournalParameterOfflinePocketFixtures";

const { patchTheme, report } = JournalParameterOfflinePocketFixtures;

test("pocket-inference guards overshooting reveal easing even without cutaway", () => {
  const source = patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.2, -0.4, 0.8, 1.4] } },
          semantic: {
            motion: {
              easingProfile: "authored",
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
  const checked = report(
    "pocket-inference",
    { ...DEFAULT_INPUT, showCutaway: false },
    source,
  );
  assert.equal(checked.ok, false);
  assert.ok(checked.issues.length > 0);
  assert.ok(
    checked.issues.every((issue) => {
      return issue.reason === "unsupported-geometry";
    }),
  );
});

test("pocket-inference remains valid across slow and fast tempo extremes", () => {
  [0.8, 1.5].forEach((tempo) => {
    const source = patchTheme({
      patch: {
        other: {
          video: {
            atomic: { tempo: { selected: tempo } },
            semantic: { motion: { tempo: "$atomic.tempo.selected" } },
          },
        },
      },
    });
    assert.equal(report("pocket-inference", DEFAULT_INPUT, source).ok, true);
  });
});

test("pocket-inference attributes rough box only to box-bounded slots", () => {
  const roughBox = report(
    "pocket-inference",
    DEFAULT_INPUT,
    patchTheme({
      patch: {
        other: {
          video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
        },
      },
    }),
  );
  assert.equal(roughBox.ok, false);
  assert.ok(
    roughBox.issues.some((issue) => {
      return (
        issue.slotId === "copy.device" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(
    roughBox.issues.some((issue) => {
      return issue.slotId === "copy.example";
    }),
    false,
  );
});

test("pocket-inference attributes rough shape only to shape-neighboring slots", () => {
  const roughShapeSource = patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
  const tabletShape = report(
    "pocket-inference",
    { ...DEFAULT_INPUT, deviceShape: "tablet" },
    roughShapeSource,
  );
  const laptopShape = report(
    "pocket-inference",
    { ...DEFAULT_INPUT, deviceShape: "laptop" },
    roughShapeSource,
  );
  assert.equal(tabletShape.ok, false);
  assert.equal(
    tabletShape.issues.some((issue) => {
      return issue.slotId === "input.label" || issue.slotId === "copy.boundary";
    }),
    false,
  );
  assert.ok(
    laptopShape.issues.some((issue) => {
      return (
        issue.slotId === "copy.boundary" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
});

test("pocket-inference admits extreme Classic theme overrides without rejection", () => {
  const extremeClassic = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "pocket-extreme-classic",
    label: "Pocket Extreme Classic",
    extends: "classic",
    other: {
      video: {
        atomic: { multiplier: { triple: 3 } },
        semantic: {
          sketch: {
            box: "$sketch.profile.rough",
            shape: "$sketch.profile.rough",
          },
          stroke: { scale: "$atomic.multiplier.triple" },
          corner: { scale: "$atomic.multiplier.triple" },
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
  assert.equal(report("pocket-inference", DEFAULT_INPUT, source).ok, true);
});
