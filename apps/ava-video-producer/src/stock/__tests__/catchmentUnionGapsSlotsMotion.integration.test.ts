/** Catchment Union Gaps travel easing, tempo, and rough attribution tests. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { BoundaryBoundedCarbonCatchmentFixtures as fixtures } from "./BoundaryBoundedCarbonCatchmentFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "catchment-union-gaps";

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

function _patchSketchProfile(kind: "box" | "shape"): VideoThemeSource {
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

test("catchment union guards travel easing on uncovered household rows and admits slow and fast tempos", () => {
  const input = stockContracts[preset].defaultInput;
  const overshootSource = _patchTravelOvershoot();
  const report = fixtures.report(preset, input, overshootSource);
  assert.equal(report.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      report,
      "households.3.label",
      "motion.travel.easing",
    ) &&
      !_hasUnsupportedGeometry(
        report,
        "households.0.label",
        "motion.travel.easing",
      ) &&
      !_hasUnsupportedGeometry(report, "copy.covered", "motion.travel.easing"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, overshootSource, 72);
  });

  [0.8, 1.5].forEach((tempo) => {
    const tempoSource = _patchTempo(tempo);
    const tempoReport = fixtures.report(preset, input, tempoSource);
    assert.equal(tempoReport.ok, true, JSON.stringify(tempoReport.issues));
    [0, 72, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, tempoSource, frame);
      });
    });
  });
});

test("catchment union attributes rough box honestly", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSketchProfile("box"),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughBoxReport,
      "households.3.label",
      "sketch.box",
    ) &&
      !_hasUnsupportedGeometry(
        roughBoxReport,
        "households.0.label",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(
        roughBoxReport,
        "catchments.0.label",
        "sketch.box",
      ),
    JSON.stringify(roughBoxReport.issues),
  );
});

test("catchment union attributes rough shape honestly", () => {
  const input = stockContracts[preset].defaultInput;
  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSketchProfile("shape"),
  );
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "catchments.0.label",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "households.0.index",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "copy.covered",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
});

test("catchment union admits Classic under extreme rough and easing tokens", () => {
  const input = stockContracts[preset].defaultInput;
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 150);
  });
});
