/** Contact Window Overlap motion easing, tempo, and sketch guards. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ContactWindowOverlap/ContactWindowOverlap.fixtures";
import { CommunityMaterialComputeContactFixtures as harness } from "./CommunityMaterialComputeContactFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ContactWindowOverlap/ContactWindowOverlap.schema";

const PRESET = "contact-window-overlap";
const CHANGED_INPUT: Input = fixtures[3].input;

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

function _patchOvershoot(
  axis: "travel" | "reveal",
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
              [axis]: { easing: "$atomic.easing.overshoot" },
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
            motion: {
              easingProfile: "authored",
              tempo: "$atomic.tempo.slow",
              travel: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("contact-window-overlap guards positive and negative travel and reveal overshoot while admitting tempo", () => {
  (
    [
      ["travel", "investigationWindow.label", "motion.travel.easing"],
      ["reveal", "ledger.0.label", "motion.reveal.easing"],
    ] as const
  ).forEach(([axis, slotId, field]) => {
    (
      [
        [0.3, 2, 0.6, 2],
        [0.3, -1, 0.6, -1],
      ] as const
    ).forEach((bezier) => {
      const checked = harness.report(
        PRESET,
        CHANGED_INPUT,
        _patchOvershoot(axis, bezier),
      );
      assert.equal(checked.ok, false);
      assert.ok(
        _hasGeometryIssue(checked, slotId, field) &&
          !_hasGeometryIssue(checked, "copy.qualifier", field),
        JSON.stringify(checked.issues),
      );
    });
  });
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(harness.report(PRESET, CHANGED_INPUT, source).ok, true);
    assert.doesNotThrow(() => {
      return harness.render(PRESET, CHANGED_INPUT, source, 150);
    });
  });
});

test("contact-window-overlap attributes sketch.box and sketch.shape differentially", () => {
  const roughBox = harness.report(PRESET, CHANGED_INPUT, _patchSketch("box"));
  assert.ok(
    _hasGeometryIssue(roughBox, "investigationWindow.label", "sketch.box") &&
      !_hasGeometryIssue(roughBox, "sceneLabel", "sketch.box") &&
      !_hasGeometryIssue(roughBox, "copy.qualifier", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );
  const roughShape = harness.report(
    PRESET,
    CHANGED_INPUT,
    _patchSketch("shape"),
  );
  assert.ok(
    _hasGeometryIssue(roughShape, "axis.start", "sketch.shape") &&
      _hasGeometryIssue(roughShape, "axis.end", "sketch.shape") &&
      _hasGeometryIssue(roughShape, "records.3.label", "sketch.shape") &&
      !_hasGeometryIssue(roughShape, "sceneLabel", "sketch.shape") &&
      !_hasGeometryIssue(roughShape, "copy.qualifier", "sketch.shape"),
    JSON.stringify(roughShape.issues),
  );
});

test("contact-window-overlap admits extreme Classic overrides without rejection", () => {
  const classicExtreme = _createClassicExtreme();
  assert.equal(harness.report(PRESET, DEFAULT_INPUT, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return harness.render(PRESET, DEFAULT_INPUT, classicExtreme, 150);
  });
});
