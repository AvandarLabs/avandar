/** Carbon Storage Accounting travel easing, tempo, and rough attribution. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { BoundaryBoundedCarbonCatchmentFixtures as fixtures } from "./BoundaryBoundedCarbonCatchmentFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "carbon-storage-accounting";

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

test("carbon storage guards travel easing on ribbon-adjacent slots and admits slow and fast tempos", () => {
  const input = stockContracts[preset].defaultInput;
  const overshootSource = _patchTravelOvershoot();
  const report = fixtures.report(preset, input, overshootSource);
  assert.equal(report.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      report,
      "capture.capturedTonnesCO2",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        report,
        "operatingEmissions.0.label",
        "motion.travel.easing",
      ) &&
      !_hasUnsupportedGeometry(
        report,
        "boundary.label",
        "motion.travel.easing",
      ) &&
      !_hasUnsupportedGeometry(report, "net.retained", "motion.travel.easing"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, overshootSource, 84);
  });

  [0.8, 1.5].forEach((tempo) => {
    const tempoSource = _patchTempo(tempo);
    const tempoReport = fixtures.report(preset, input, tempoSource);
    assert.equal(tempoReport.ok, true, JSON.stringify(tempoReport.issues));
    [24, 54, 84, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, tempoSource, frame);
      });
    });
  });
});

test("carbon storage attributes rough box and rough shape honestly", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSketchProfile("box"),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "copy.capture", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "copy.retained", "sketch.box") &&
      !_hasUnsupportedGeometry(
        roughBoxReport,
        "operatingEmissions.0.label",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(roughBoxReport, "net.retained", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );
  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSketchProfile("shape"),
  );
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "copy.air", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "net.subtractionMark",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "boundary.label",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
});

test("carbon storage attributes rough and travel obstacles on exposed action and disclaimer slots", () => {
  const base = stockContracts[preset].defaultInput;
  const exposedAction = {
    ...base,
    decision: {
      ...base.decision,
      actionLabel: "WWWWWWWWWWWWWWWWWWWWWW WWWWWWWWW",
    },
    copy: { ...base.copy, air: "", capture: "", released: "" },
  };
  assert.ok(
    _hasUnsupportedGeometry(
      fixtures.report(preset, exposedAction, _patchSketchProfile("box")),
      "decision.actionLabel",
      "sketch.box",
    ) &&
      _hasUnsupportedGeometry(
        fixtures.report(preset, exposedAction, _patchSketchProfile("shape")),
        "decision.actionLabel",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        fixtures.report(preset, exposedAction, _patchTravelOvershoot()),
        "decision.actionLabel",
        "motion.travel.easing",
      ),
  );
  const exposedDisclaimer = {
    ...base,
    copy: {
      ...base.copy,
      accountingUnit: "",
      massUnit: "",
      disclaimer: "W".repeat(48),
    },
  };
  assert.ok(
    _hasUnsupportedGeometry(
      fixtures.report(preset, exposedDisclaimer, _patchSketchProfile("shape")),
      "copy.disclaimer",
      "sketch.shape",
    ),
  );
});

test("carbon storage admits Classic under extreme rough and easing tokens", () => {
  const input = stockContracts[preset].defaultInput;
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 150);
  });
});
