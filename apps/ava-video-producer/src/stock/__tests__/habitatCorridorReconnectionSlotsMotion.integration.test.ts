/** Habitat Corridor Reconnection motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "habitat-corridor-reconnection";

function _hasUnsupportedGeometry(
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

function _patchTravelOvershoot(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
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

function _patchRoughSketch(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _patchTempo(tempo: number): VideoThemeSource {
  return fixtures.patchTheme({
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

function _createClassicExtremeTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "arial",
    patch: {
      other: {
        video: {
          atomic: {
            multiplier: { triple: 3 },
            tempo: { slow: 0.8 },
            easing: { overshoot: [0.3, -1, 0.6, 2] },
          },
          semantic: {
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
            stroke: { scale: "$atomic.multiplier.triple" },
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

test("habitat corridor reconnection guards travel easing and certifies valid tempos", () => {
  const input = stockContracts[preset].fixtures[3].input;
  const overshootSource = _patchTravelOvershoot();
  const overshootReport = fixtures.report(preset, input, overshootSource);
  assert.equal(overshootReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      overshootReport,
      "copy.crossing",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        overshootReport,
        "decision.actorLabel",
        "motion.travel.easing",
      ),
    JSON.stringify(overshootReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, overshootSource, 68);
  });

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [32, 68, 95, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("habitat corridor reconnection attributes rough box and shape honestly while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const box = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(box.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(box, "decision.actorLabel", "sketch.box") &&
      _hasUnsupportedGeometry(box, "corridor.label", "sketch.box") &&
      !_hasUnsupportedGeometry(box, "copy.crossing", "sketch.box") &&
      !_hasUnsupportedGeometry(box, "copy.disclaimer", "sketch.box"),
    JSON.stringify(box.issues),
  );
  const shape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(shape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(shape, "copy.crossing", "sketch.shape") &&
      _hasUnsupportedGeometry(shape, "patches.0.label", "sketch.shape") &&
      !_hasUnsupportedGeometry(shape, "copy.disclaimer", "sketch.shape"),
    JSON.stringify(shape.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 68);
  });
});
