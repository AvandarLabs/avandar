/** Pocket Inference motion easing, tempo, rough sketch, and Classic checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSchemas } from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { DEFAULT_INPUT } from "../presets/PocketInference/PocketInference.fixtures";
import { JournalParameterOfflinePocketFixtures } from "./JournalParameterOfflinePocketFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const { patchTheme, render, report } = JournalParameterOfflinePocketFixtures;

function _hasUnsupportedSlot(checked: TextFitReport, slotId: string): boolean {
  return checked.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === "unsupported-geometry";
  });
}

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
  assert.throws(() => {
    return render(
      "pocket-inference",
      { ...DEFAULT_INPUT, showCutaway: false },
      source,
      60,
    );
  });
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

test("pocket-inference attributes rough shape to notch and laptop-base neighbors", () => {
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
  assert.ok(_hasUnsupportedSlot(tabletShape, "copy.device"));
  assert.equal(_hasUnsupportedSlot(tabletShape, "input.label"), false);
  assert.equal(_hasUnsupportedSlot(tabletShape, "copy.boundary"), false);
  assert.ok(_hasUnsupportedSlot(laptopShape, "copy.boundary"));
  assert.equal(_hasUnsupportedSlot(laptopShape, "copy.device"), false);
});

test("pocket-inference attributes rough box and laptop shape to copy.example when copy.boundary is blank", () => {
  const blankBoundaryLaptop = {
    ...DEFAULT_INPUT,
    deviceShape: "laptop" as const,
    copy: { ...DEFAULT_INPUT.copy, boundary: " " },
  };
  const roughBox = report(
    "pocket-inference",
    blankBoundaryLaptop,
    patchTheme({
      patch: {
        other: {
          video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
        },
      },
    }),
  );
  const roughShape = report(
    "pocket-inference",
    blankBoundaryLaptop,
    patchTheme({
      patch: {
        other: {
          video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
        },
      },
    }),
  );
  assert.ok(_hasUnsupportedSlot(roughBox, "copy.example"));
  assert.ok(_hasUnsupportedSlot(roughShape, "copy.example"));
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
  [26, 44, 150].forEach((frame) => {
    assert.doesNotThrow(() => {
      return render("pocket-inference", DEFAULT_INPUT, source, frame);
    });
  });
});
