/** Uncertainty Unfold motion easing, tempo, rough-box, and rough-shape. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SealedFoundationUncertaintyWorkFixtures as fixtures } from "./SealedFoundationUncertaintyWorkFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/UncertaintyUnfold/UncertaintyUnfold.schema";

const preset = "uncertainty-unfold";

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

function _patchOvershoot(kind: "reveal" | "travel"): VideoThemeSource {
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
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("uncertainty unfold guards reveal and travel easing even when reference and values are hidden", () => {
  const minimalInput: Input = {
    ...stockContracts[preset].defaultInput,
    reference: null,
    showValues: false,
  };
  (["reveal", "travel"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, minimalInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "contextLabel",
        `motion.${kind}.easing`,
      ) &&
        _hasUnsupportedGeometry(report, "axis.min", `motion.${kind}.easing`) &&
        _hasUnsupportedGeometry(
          report,
          "interpretation",
          `motion.${kind}.easing`,
        ),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, minimalInput, source, 90);
    });
  });

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, minimalInput, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [18, 90, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, minimalInput, source, frame);
      });
    });
  });
});

function _patchSketchProfile(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

test("uncertainty unfold attributes rough box on band-adjacent slots while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSketchProfile("box"),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "axis.min", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "estimate.lower", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBoxReport, "contextLabel", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBoxReport, "interpretation", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 90);
  });
});

test("uncertainty unfold attributes rough shape on ruler- and blade-adjacent slots", () => {
  const input = stockContracts[preset].defaultInput;
  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSketchProfile("shape"),
  );
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "axis.min", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "reference.label",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "estimate.lower",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "contextLabel",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
});
