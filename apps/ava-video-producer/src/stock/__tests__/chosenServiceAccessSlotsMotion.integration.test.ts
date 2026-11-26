/** Chosen Service Access easing, tempo, rough-box, and rough-shape checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ChosenServiceAccess/ChosenServiceAccess.schema";

const preset = "chosen-service-access";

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

test("chosen service access guards travel easing overshoot while admitting tempo scaling", () => {
  const input = stockContracts[preset].defaultInput;
  const overshootSource = _patchTravelOvershoot();
  const report = fixtures.report(preset, input, overshootSource);
  assert.equal(report.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      report,
      "services.0.label",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        report,
        "labels.participant",
        "motion.travel.easing",
      ) &&
      _hasUnsupportedGeometry(
        report,
        "scenarioCaption",
        "motion.travel.easing",
      ),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, overshootSource, 90);
  });

  [0.8, 1.5].forEach((tempo) => {
    const tempoSource = _patchTempo(tempo);
    const tempoReport = fixtures.report(preset, input, tempoSource);
    assert.equal(tempoReport.ok, true, JSON.stringify(tempoReport.issues));
    [24, 90, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, tempoSource, frame);
      });
    });
  });
});

test("chosen service access attributes rough box honestly by accessChange and admits Classic", () => {
  const rampInput = stockContracts[preset].defaultInput;
  const clearInput: Input = {
    ...rampInput,
    accessChange: "clear-entrance",
  };
  const roughBoxSource = _patchSketchProfile("box");

  const rampReport = fixtures.report(preset, rampInput, roughBoxSource);
  assert.equal(rampReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(rampReport, "services.0.label", "sketch.box") &&
      _hasUnsupportedGeometry(rampReport, "labels.choice", "sketch.box") &&
      !_hasUnsupportedGeometry(
        rampReport,
        "labels.participant",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(rampReport, "scenarioCaption", "sketch.box"),
    JSON.stringify(rampReport.issues),
  );

  const clearReport = fixtures.report(preset, clearInput, roughBoxSource);
  assert.equal(clearReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(clearReport, "labels.participant", "sketch.box") &&
      _hasUnsupportedGeometry(clearReport, "scenarioCaption", "sketch.box"),
    JSON.stringify(clearReport.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, rampInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, rampInput, classicExtreme, 90);
  });
});

test("chosen service access attributes rough shape across sketched scene boundaries", () => {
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
      "services.0.label",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "labels.participant",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "scenarioCaption",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
});
