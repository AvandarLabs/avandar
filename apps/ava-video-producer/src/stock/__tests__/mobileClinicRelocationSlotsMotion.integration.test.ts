/** Mobile Clinic Relocation motion, tempo, and sketch geometry checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "mobile-clinic-relocation";
const OVERSHOOTS = [
  ["positive", [0.3, 2, 0.6, 2]],
  ["negative", [0.3, -1, 0.6, -1]],
] as const;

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
  kind: "travel" | "exit" | "entrance",
  bezier: readonly [number, number, number, number],
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [...bezier] } },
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

function _patchSketch(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _createClassicExtreme(): VideoThemeSource {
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
              exit: { easing: "$atomic.easing.overshoot" },
              entrance: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("mobile clinic relocation guards positive and negative travel, exit, and entrance overshoot", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  (["travel", "exit", "entrance"] as const).forEach((kind) => {
    OVERSHOOTS.forEach(([direction, bezier]) => {
      const report = fixtures.report(
        preset,
        defaultInput,
        _patchOvershoot(kind, bezier),
      );
      assert.equal(report.ok, false);
      assert.ok(
        _hasUnsupportedGeometry(report, "copy.map", `motion.${kind}.easing`) &&
          !_hasUnsupportedGeometry(
            report,
            "sceneLabel",
            `motion.${kind}.easing`,
          ) &&
          !_hasUnsupportedGeometry(
            report,
            "people.0.label",
            `motion.${kind}.easing`,
          ),
        `${kind}/${direction}:${JSON.stringify(report.issues)}`,
      );
    });
  });
});

test("mobile clinic relocation admits slower and faster valid tempos", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, defaultInput, source).ok, true);
    assert.doesNotThrow(() => {
      return fixtures.render(preset, defaultInput, source, 72);
    });
  });
});

test("mobile clinic relocation attributes rough box and rough shape differentially while admitting Classic", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const boxReport = fixtures.report(preset, defaultInput, _patchSketch("box"));
  assert.equal(boxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(boxReport, "slots.0.label", "sketch.box") &&
      !_hasUnsupportedGeometry(boxReport, "sceneLabel", "sketch.box") &&
      !_hasUnsupportedGeometry(boxReport, "copy.map", "sketch.box") &&
      !_hasUnsupportedGeometry(boxReport, "people.0.label", "sketch.box"),
    JSON.stringify(boxReport.issues),
  );
  const shapeReport = fixtures.report(
    preset,
    defaultInput,
    _patchSketch("shape"),
  );
  assert.equal(shapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(shapeReport, "copy.clinic", "sketch.shape") &&
      _hasUnsupportedGeometry(shapeReport, "sites.0.label", "sketch.shape") &&
      !_hasUnsupportedGeometry(shapeReport, "slots.0.label", "sketch.shape") &&
      !_hasUnsupportedGeometry(shapeReport, "sceneLabel", "sketch.shape") &&
      !_hasUnsupportedGeometry(shapeReport, "people.0.label", "sketch.shape"),
    JSON.stringify(shapeReport.issues),
  );
  const classicExtreme = _createClassicExtreme();
  assert.equal(fixtures.report(preset, defaultInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, defaultInput, classicExtreme, 72);
  });
});
