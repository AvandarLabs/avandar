/** Vaccination Session Balance motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "vaccination-session-balance";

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

function _patchOvershoot(
  kind: "entrance" | "reveal" | "travel",
): VideoThemeSource {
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
              reveal: { easing: "$atomic.easing.overshoot" },
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("vaccination session guards entrance, reveal, and travel easing while admitting varied tempo", () => {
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
      "copy.opening",
      "motion.entrance.easing",
    ) &&
      !_hasUnsupportedGeometry(
        entranceReport,
        "sceneLabel",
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
      "recipients.0.label",
      "motion.travel.easing",
    ),
    JSON.stringify(travelReport.issues),
  );
  const revealReport = fixtures.report(
    preset,
    input,
    _patchOvershoot("reveal"),
  );
  assert.equal(revealReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "totals.equation",
      "motion.reveal.easing",
    ),
    JSON.stringify(revealReport.issues),
  );
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, input, source).ok, true);
    assert.doesNotThrow(() => {
      return fixtures.render(preset, input, source, 120);
    });
  });
});

test("vaccination session attributes rough box and rough shape accurately while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchRoughSketch("box"),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughBoxReport,
      "recipients.0.label",
      "sketch.box",
    ) &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "copy.administered",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(roughBoxReport, "sceneLabel", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );
  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchRoughSketch("shape"),
  );
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "copy.opening", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "copy.remaining",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(roughShapeReport, "sceneLabel", "sketch.shape"),
    JSON.stringify(roughShapeReport.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 120);
  });
});
