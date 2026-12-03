/** Dose Cohort Return Paths motion easing, tempo, and rough-shape checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ContourDoseObservationGlobeFixtures as fixtures } from "./ContourDoseObservationGlobeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "dose-cohort-return-paths";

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

function _patchTravelEasing(
  curve: readonly [number, number, number, number],
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [...curve] } },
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

function _patchTempoAndStagger(
  tempo: number,
  staggerScale: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { selected: tempo },
            multiplier: { stagger: staggerScale },
          },
          semantic: {
            motion: {
              tempo: "$atomic.tempo.selected",
              staggerScale: "$atomic.multiplier.stagger",
            },
          },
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

test("dose cohort return paths guards positive and negative travel overshoot", () => {
  const input = stockContracts[preset].defaultInput;
  const curves = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ] as const;
  curves.forEach((curve) => {
    const overshootSource = _patchTravelEasing(curve);
    const report = fixtures.report(preset, input, overshootSource);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "visits.0.label",
        "motion.travel.easing",
      ) &&
        _hasUnsupportedGeometry(
          report,
          "visits.0.fraction",
          "motion.travel.easing",
        ) &&
        !_hasUnsupportedGeometry(
          report,
          "sceneLabel",
          "motion.travel.easing",
        ) &&
        !_hasUnsupportedGeometry(
          report,
          "copy.retained",
          "motion.travel.easing",
        ),
      JSON.stringify(report.issues),
    );
    assert.throws(() => {
      return fixtures.render(preset, input, overshootSource, 40);
    });
  });
});

test("dose cohort return paths admits scaled tempo and stagger", () => {
  const input = stockContracts[preset].defaultInput;
  [
    [0.8, 1.5],
    [1.5, 0.5],
  ].forEach(([tempo, staggerScale]) => {
    const source = _patchTempoAndStagger(tempo, staggerScale);
    const tempoReport = fixtures.report(preset, input, source);
    assert.equal(tempoReport.ok, true, JSON.stringify(tempoReport.issues));
    [24, 48, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("dose cohort return paths attributes rough shape differentially without false rough-box hits", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchRoughSketch("box"),
  );
  assert.equal(roughBoxReport.ok, true, JSON.stringify(roughBoxReport.issues));
  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchRoughSketch("shape"),
  );
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "visits.0.fraction",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "copy.recorded",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "visits.0.label",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "copy.retained",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 48);
  });
});
