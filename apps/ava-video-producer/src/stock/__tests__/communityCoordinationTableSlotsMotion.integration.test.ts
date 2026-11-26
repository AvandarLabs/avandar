/** Community Coordination Table motion easing, tempo, and sketch guards. */

import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_INPUT } from "../presets/CommunityCoordinationTable/CommunityCoordinationTable.fixtures";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const PRESET = "community-coordination-table";

function _hasGeometryIssue(
  report: TextFitReport,
  slotId: string,
  field: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      issue.reason === "unsupported-geometry" &&
      issue.field === field
    );
  });
}

function _patchTravelOvershoot(
  bezier: readonly [number, number, number, number],
): VideoThemeSource {
  return harness.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [...bezier] } },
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
}

function _patchTempo(tempo: number): VideoThemeSource {
  return harness.patchTheme({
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

function _patchSketch(kind: "box" | "shape"): VideoThemeSource {
  return harness.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _createClassicExtreme(): VideoThemeSource {
  return harness.patchTheme({
    font: "arial",
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { slow: 0.8 },
            multiplier: { extreme: 3 },
            easing: { overshoot: [0.3, -1, 0.6, 2] },
          },
          semantic: {
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
            stroke: { scale: "$atomic.multiplier.extreme" },
            corner: { scale: "$atomic.multiplier.extreme" },
            motion: {
              easingProfile: "authored",
              tempo: "$atomic.tempo.slow",
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("community-coordination-table guards positive and negative travel overshoot while admitting tempo scaling", () => {
  (
    [
      [0.3, 2, 0.6, 2],
      [0.3, -1, 0.6, -1],
    ] as const
  ).forEach((bezier) => {
    const checked = harness.report(
      PRESET,
      DEFAULT_INPUT,
      _patchTravelOvershoot(bezier),
    );
    assert.equal(checked.ok, false);
    assert.ok(
      _hasGeometryIssue(checked, "teams.1.ordinal", "motion.travel.easing") &&
        !_hasGeometryIssue(checked, "places.0.key", "motion.travel.easing") &&
        !_hasGeometryIssue(
          checked,
          "teams.0.legendKey",
          "motion.travel.easing",
        ),
      JSON.stringify(checked.issues),
    );
  });
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(harness.report(PRESET, DEFAULT_INPUT, source).ok, true);
    assert.doesNotThrow(() => {
      return harness.render(PRESET, DEFAULT_INPUT, source, 150);
    });
  });
});

test("community-coordination-table attributes sketch.box and sketch.shape differentially by markerStyle", () => {
  const roughBox = _patchSketch("box");
  const roughShape = _patchSketch("shape");
  const woodBox = harness.report(PRESET, DEFAULT_INPUT, roughBox);
  assert.ok(
    _hasGeometryIssue(woodBox, "teams.0.ordinal", "sketch.box") &&
      !_hasGeometryIssue(woodBox, "scenarioCaption", "sketch.box") &&
      !_hasGeometryIssue(woodBox, "planLabels.initial", "sketch.box"),
    JSON.stringify(woodBox.issues),
  );
  const flagInput = { ...DEFAULT_INPUT, markerStyle: "flags" as const };
  const flagShape = harness.report(PRESET, flagInput, roughShape);
  assert.ok(
    _hasGeometryIssue(flagShape, "teams.0.ordinal", "sketch.shape") &&
      !_hasGeometryIssue(flagShape, "scenarioCaption", "sketch.shape"),
    JSON.stringify(flagShape.issues),
  );
  assert.equal(
    _hasGeometryIssue(
      harness.report(PRESET, flagInput, roughBox),
      "teams.0.ordinal",
      "sketch.box",
    ),
    false,
  );
});

test("community-coordination-table admits extreme Classic overrides without rejection", () => {
  const classicExtreme = _createClassicExtreme();
  assert.equal(harness.report(PRESET, DEFAULT_INPUT, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return harness.render(PRESET, DEFAULT_INPUT, classicExtreme, 150);
  });
});
