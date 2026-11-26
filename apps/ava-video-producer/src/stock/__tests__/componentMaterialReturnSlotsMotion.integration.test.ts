/** Component Material Return motion easing, tempo, and sketch guards. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSchemas } from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { DEFAULT_INPUT } from "../presets/ComponentMaterialReturn/ComponentMaterialReturn.fixtures";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import type { Input } from "../presets/ComponentMaterialReturn/ComponentMaterialReturn.schema";

const PRESET = "component-material-return";
const APPLIANCE_DEFAULT: Input = {
  ...DEFAULT_INPUT,
  assemblyShape: "appliance",
};

test("component-material-return rejects overshooting travel and reveal easing on motion-coupled slots", () => {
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
  const checked = harness.report(PRESET, APPLIANCE_DEFAULT, source);
  assert.equal(checked.ok, false);
  assert.ok(
    checked.issues.some((issue) => {
      return (
        issue.slotId === "items.0.ordinal" &&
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

test("component-material-return stays valid across slow and fast tempo extremes", () => {
  [0.8, 1.5].forEach((tempo) => {
    const source = harness.patchTheme({
      patch: { other: { video: { semantic: { motion: { tempo } } } } },
    });
    assert.equal(harness.report(PRESET, APPLIANCE_DEFAULT, source).ok, true);
  });
});

test("component-material-return attributes sketch.box only to box-neighboring slots", () => {
  const roughBox = harness.report(
    PRESET,
    APPLIANCE_DEFAULT,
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
        issue.slotId === "quantities.assembled" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(
    roughBox.issues.some((issue) => {
      return issue.slotId === "decision.actorLabel";
    }),
    false,
  );
});

test("component-material-return attributes sketch.shape only to shape-neighboring slots", () => {
  const roughShape = harness.report(
    PRESET,
    APPLIANCE_DEFAULT,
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
        issue.slotId === "quantities.returned" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(
    roughShape.issues.some((issue) => {
      return issue.slotId === "copy.disclaimer";
    }),
    false,
  );
});

test("component-material-return admits extreme Classic overrides without rejection", () => {
  const extremeClassic = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "material-extreme-classic",
    label: "Material Extreme Classic",
    extends: "classic",
    other: {
      video: {
        atomic: { multiplier: { extreme: 3 } },
        semantic: {
          sketch: { box: { roughness: 1 }, shape: { roughness: 1 } },
          stroke: { scale: "$atomic.multiplier.extreme" },
          corner: { scale: "$atomic.multiplier.extreme" },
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
