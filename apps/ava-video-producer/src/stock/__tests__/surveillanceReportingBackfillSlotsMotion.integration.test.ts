/** Surveillance Reporting Backfill motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "surveillance-reporting-backfill";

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

function _patchOvershoot(kind: "entrance" | "travel"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
          semantic: {
            motion: {
              easingProfile: "authored",
              [kind]: { easing: "$atomic.easing.overshoot" },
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
              entrance: { easing: "$atomic.easing.overshoot" },
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("surveillance backfill guards entrance and travel easing while admitting varied tempo", () => {
  const input = stockContracts[preset].defaultInput;
  const entranceReport = fixtures.report(
    preset,
    input,
    _patchOvershoot("entrance"),
  );
  assert.equal(entranceReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      entranceReport,
      "totals.earlier",
      "motion.entrance.easing",
    ) &&
      !_hasUnsupportedGeometry(
        entranceReport,
        "copy.context",
        "motion.entrance.easing",
      ),
    JSON.stringify(entranceReport.issues),
  );
  const travelReport = fixtures.report(
    preset,
    input,
    _patchOvershoot("travel"),
  );
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "tokens.0.key",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "eventBins.0.label",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, input, source).ok, true);
    assert.doesNotThrow(() => {
      return fixtures.render(preset, input, source, 60);
    });
  });
});

test("surveillance backfill attributes rough box and rough shape accurately while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchRoughSketch("box"),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "tokens.0.key", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "eventBins.0.label",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(roughBoxReport, "copy.context", "sketch.box"),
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
      "totals.earlier",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "copy.newReports",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "eventBins.0.label",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 60);
  });
});
