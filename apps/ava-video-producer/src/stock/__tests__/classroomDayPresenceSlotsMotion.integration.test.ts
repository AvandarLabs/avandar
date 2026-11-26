/** Classroom Day Presence easing, tempo, rough-box, and rough-shape checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "classroom-day-presence";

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

function _patchRevealOvershoot(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
          semantic: {
            motion: {
              easingProfile: "authored",
              reveal: { easing: "$atomic.easing.overshoot" },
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
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("classroom day presence guards reveal easing on animated desk slots while admitting tempo scaling", () => {
  const input = stockContracts[preset].defaultInput;
  const overshootSource = _patchRevealOvershoot();
  const report = fixtures.report(preset, input, overshootSource);
  assert.equal(report.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(report, "caption", "motion.reveal.easing") &&
      _hasUnsupportedGeometry(
        report,
        "learners.0.label",
        "motion.reveal.easing",
      ) &&
      _hasUnsupportedGeometry(
        report,
        "learners.3.unknown",
        "motion.reveal.easing",
      ) &&
      !_hasUnsupportedGeometry(report, "days.0.label", "motion.reveal.easing"),
    JSON.stringify(report.issues),
  );

  [0.8, 1.5].forEach((tempo) => {
    const tempoSource = _patchTempo(tempo);
    const tempoReport = fixtures.report(preset, input, tempoSource);
    assert.equal(tempoReport.ok, true, JSON.stringify(tempoReport.issues));
    [24, 60, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, tempoSource, frame);
      });
    });
  });
});

test("classroom day presence attributes rough box and rough shape honestly and admits Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSketchProfile("box"),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "learners.0.label", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "labels.absent", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBoxReport, "days.0.label", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBoxReport, "labels.roster", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );

  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSketchProfile("shape"),
  );
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "days.0.label", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "learners.0.label",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "labels.unknown",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "totals.roster",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 110);
  });
});
