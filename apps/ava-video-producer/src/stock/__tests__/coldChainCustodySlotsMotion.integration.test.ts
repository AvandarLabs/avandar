/** Cold Chain Custody easing, tempo, rough-box, and rough-shape checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ColdChainCustody/ColdChainCustody.schema";

const preset = "cold-chain-custody";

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

test("cold chain custody guards travel easing on lane slots while admitting tempo scaling", () => {
  const input = stockContracts[preset].defaultInput;
  const overshootSource = _patchTravelOvershoot();
  const report = fixtures.report(preset, input, overshootSource);
  assert.equal(report.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(report, "crates.0.label", "motion.travel.easing") &&
      _hasUnsupportedGeometry(report, "crates.0.id", "motion.travel.easing") &&
      !_hasUnsupportedGeometry(report, "copy.arrival", "motion.travel.easing"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, overshootSource, 82);
  });

  [0.8, 1.5].forEach((tempo) => {
    const tempoSource = _patchTempo(tempo);
    const tempoReport = fixtures.report(preset, input, tempoSource);
    assert.equal(tempoReport.ok, true, JSON.stringify(tempoReport.issues));
    [32, 82, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, tempoSource, frame);
      });
    });
  });
});

test("cold chain custody attributes rough box and rough shape honestly by mode and admits Classic", () => {
  const globeInput = stockContracts[preset].defaultInput;
  const schematicInput: Input = {
    ...globeInput,
    geographyMode: "schematic-only",
  };
  const roughBoxReport = fixtures.report(
    preset,
    globeInput,
    _patchSketchProfile("box"),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughBoxReport,
      "copy.acknowledged",
      "sketch.box",
    ) &&
      _hasUnsupportedGeometry(roughBoxReport, "crates.0.id", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBoxReport, "copy.logged", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBoxReport, "copy.arrival", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );

  const roughShapeGlobe = fixtures.report(
    preset,
    globeInput,
    _patchSketchProfile("shape"),
  );
  const roughShapeSchematic = fixtures.report(
    preset,
    schematicInput,
    _patchSketchProfile("shape"),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughShapeGlobe, "sceneLabel", "sketch.shape") &&
      !_hasUnsupportedGeometry(
        roughShapeSchematic,
        "sceneLabel",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(roughShapeGlobe, "copy.logged", "sketch.shape") &&
      !_hasUnsupportedGeometry(
        roughShapeGlobe,
        "copy.acknowledged",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeGlobe.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, globeInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, globeInput, classicExtreme, 82);
  });
});
