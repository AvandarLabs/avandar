/** Location Uncertainty Boundary motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "location-uncertainty-boundary";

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

function _patchRevealCurve(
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
              reveal: { easing: "$atomic.easing.overshoot" },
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
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("location uncertainty boundary guards positive and negative reveal overshoot differentially", () => {
  const input = stockContracts[preset].defaultInput;
  const curves: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ];
  curves.forEach((curve) => {
    const source = _patchRevealCurve(curve);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "districts.0.label",
        "motion.reveal.easing",
      ) &&
        _hasUnsupportedGeometry(
          report,
          "copy.nominal",
          "motion.reveal.easing",
        ) &&
        !_hasUnsupportedGeometry(
          report,
          "copy.context",
          "motion.reveal.easing",
        ) &&
        !_hasUnsupportedGeometry(
          report,
          "summary.total",
          "motion.reveal.easing",
        ),
      JSON.stringify(report.issues),
    );
    assert.throws(() => {
      return fixtures.render(preset, input, source, 78);
    });
  });
});

test("location uncertainty boundary certifies slow and fast tempo scaling", () => {
  const input = stockContracts[preset].defaultInput;
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 54, 78, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("location uncertainty boundary attributes rough box and shape differentially while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const box = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(box.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(box, "assignments.1.label", "sketch.box") &&
      _hasUnsupportedGeometry(box, "copy.definite", "sketch.box") &&
      !_hasUnsupportedGeometry(box, "copy.context", "sketch.box") &&
      !_hasUnsupportedGeometry(box, "summary.total", "sketch.box"),
    JSON.stringify(box.issues),
  );
  const shape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(shape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(shape, "districts.0.label", "sketch.shape") &&
      _hasUnsupportedGeometry(shape, "copy.nominal", "sketch.shape") &&
      !_hasUnsupportedGeometry(shape, "copy.context", "sketch.shape") &&
      !_hasUnsupportedGeometry(shape, "summary.total", "sketch.shape"),
    JSON.stringify(shape.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 78);
  });
});

test("location uncertainty boundary omits sketch.box on lifted districts when header copy is blank", () => {
  const base = stockContracts[preset].defaultInput;
  const blankHeaderInput = {
    ...base,
    copy: { ...base.copy, context: "", possible: "" },
  };
  const report = fixtures.report(
    preset,
    blankHeaderInput,
    _patchRoughSketch("box"),
  );
  assert.equal(report.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(report, "assignments.1.label", "sketch.box") &&
      _hasUnsupportedGeometry(report, "copy.definite", "sketch.box") &&
      !_hasUnsupportedGeometry(report, "districts.0.index", "sketch.box") &&
      !_hasUnsupportedGeometry(report, "districts.0.label", "sketch.box"),
    JSON.stringify(report.issues),
  );
});
