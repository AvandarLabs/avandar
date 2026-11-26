/** Community Coordination Table motion easing, tempo, and sketch guards. */

import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSchemas } from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { DEFAULT_INPUT } from "../presets/CommunityCoordinationTable/CommunityCoordinationTable.fixtures";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";

const PRESET = "community-coordination-table";

test("community-coordination-table rejects overshooting travel easing on motion-coupled slots", () => {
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
  const checked = harness.report(PRESET, DEFAULT_INPUT, source);
  assert.equal(checked.ok, false);
  assert.ok(
    checked.issues.some((issue) => {
      return (
        issue.slotId === "teams.1.ordinal" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(
    checked.issues.some((issue) => {
      return issue.slotId === "scenarioCaption";
    }),
    false,
  );
});

test("community-coordination-table stays valid across slow and fast tempo extremes", () => {
  [0.8, 1.5].forEach((tempo) => {
    const source = harness.patchTheme({
      patch: { other: { video: { semantic: { motion: { tempo } } } } },
    });
    assert.equal(harness.report(PRESET, DEFAULT_INPUT, source).ok, true);
  });
});

test("community-coordination-table attributes sketch.box and sketch.shape by markerStyle", () => {
  const roughBox = harness.patchTheme({
    patch: {
      other: { video: { semantic: { sketch: { box: { roughness: 0.6 } } } } },
    },
  });
  const roughShape = harness.patchTheme({
    patch: {
      other: { video: { semantic: { sketch: { shape: { roughness: 0.6 } } } } },
    },
  });
  const woodBox = harness.report(PRESET, DEFAULT_INPUT, roughBox);
  assert.equal(woodBox.ok, false);
  assert.ok(
    woodBox.issues.some((issue) => {
      return (
        issue.slotId === "teams.0.ordinal" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(
    woodBox.issues.some((issue) => {
      return issue.slotId === "scenarioCaption";
    }),
    false,
  );
  const flagInput = { ...DEFAULT_INPUT, markerStyle: "flags" as const };
  const flagShape = harness.report(PRESET, flagInput, roughShape);
  assert.equal(flagShape.ok, false);
  assert.ok(
    flagShape.issues.some((issue) => {
      return (
        issue.slotId === "teams.0.ordinal" &&
        issue.reason === "unsupported-geometry"
      );
    }),
  );
  assert.equal(
    harness.report(PRESET, flagInput, roughBox).issues.some((issue) => {
      return issue.slotId === "teams.0.ordinal";
    }),
    false,
  );
});

test("community-coordination-table admits extreme Classic overrides without rejection", () => {
  const extremeClassic = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "coordination-extreme-classic",
    label: "Coordination Extreme Classic",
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
