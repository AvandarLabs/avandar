/** Contour Sediment Retention motion easing, tempo, and rough checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ContourDoseObservationGlobeFixtures as fixtures } from "./ContourDoseObservationGlobeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "contour-sediment-retention";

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

test("contour sediment retention guards positive and negative travel overshoot while admitting tempo scaling", () => {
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
        "copy.boundary",
        "motion.travel.easing",
      ) &&
        !_hasUnsupportedGeometry(
          report,
          "copy.disclaimer",
          "motion.travel.easing",
        ) &&
        !_hasUnsupportedGeometry(
          report,
          "sediment.balance",
          "motion.travel.easing",
        ),
      JSON.stringify(report.issues),
    );
    assert.throws(() => {
      return fixtures.render(preset, input, overshootSource, 60);
    });
  });
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const tempoReport = fixtures.report(preset, input, source);
    assert.equal(tempoReport.ok, true, JSON.stringify(tempoReport.issues));
    [24, 65, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("contour sediment retention attributes rough box and rough shape differentially without false positives", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchRoughSketch("box"),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "copy.boundary", "sketch.box") &&
      !_hasUnsupportedGeometry(
        roughBoxReport,
        "intervention.label",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(roughBoxReport, "copy.disclaimer", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );
  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchRoughSketch("shape"),
  );
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "intervention.label",
      "sketch.shape",
    ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "boundary.slopeLabel",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "copy.disclaimer",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
});

test("contour sediment retention admits Classic under combined rough and overshoot overrides", () => {
  const input = stockContracts[preset].defaultInput;
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 60);
  });
});
