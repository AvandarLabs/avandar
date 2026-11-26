/** Shared Experiment motion easing, tempo, stagger, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { LunchExperimentClassroomMarketFixtures as fixtures } from "./LunchExperimentClassroomMarketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SharedExperimentPredictions/SharedExperimentPredictions.schema";

const preset = "shared-experiment-predictions";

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

function _patchTempoStagger(
  tempo: number,
  staggerScale: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { selected: tempo },
            multiplier: { selectedStagger: staggerScale },
          },
          semantic: {
            motion: {
              tempo: "$atomic.tempo.selected",
              staggerScale: "$atomic.multiplier.selectedStagger",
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

function _createClassicExtremeTheme(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "arial",
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { slow: 0.8 },
            easing: { overshoot: [0.3, -1, 0.6, 2] },
          },
          semantic: {
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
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

test("shared experiment guards travel easing on moving flags while admitting tempo and stagger scales", () => {
  const input = stockContracts[preset].defaultInput;
  const overshootSource = _patchTravelOvershoot();
  const report = fixtures.report(preset, input, overshootSource);
  assert.equal(report.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      report,
      "learners.0.flag",
      "motion.travel.easing",
    ) &&
      !_hasUnsupportedGeometry(
        report,
        "labels.experiment",
        "motion.travel.easing",
      ),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, overshootSource, 42);
  });

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach(({ tempo, staggerScale }) => {
    const source = _patchTempoStagger(tempo, staggerScale);
    const timedReport = fixtures.report(preset, input, source);
    assert.equal(timedReport.ok, true, JSON.stringify(timedReport.issues));
    [36, 42, 86, 108, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("shared experiment attributes rough box and rough shape honestly while admitting Classic extremes", () => {
  const input: Input = {
    ...stockContracts[preset].defaultInput,
    showDistanceDifferences: true,
  };
  const roughBox = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "labels.origin", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "labels.experiment", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "learners.0.value", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "caption", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "learners.0.flag", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );
  const roughShape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "learners.0.flag", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShape,
        "learners.0.difference",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        roughShape,
        "labels.observation",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(roughShape, "labels.origin", "sketch.shape"),
    JSON.stringify(roughShape.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 150);
  });
});
