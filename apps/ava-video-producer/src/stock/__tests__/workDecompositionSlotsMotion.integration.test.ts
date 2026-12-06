/** Work Decomposition motion easing, tempo, stagger, and sketch checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SealedFoundationUncertaintyWorkFixtures as fixtures } from "./SealedFoundationUncertaintyWorkFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/WorkDecomposition/WorkDecomposition.schema";

const preset = "work-decomposition";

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

function _patchTempoStagger(
  tempo: number,
  staggerScale: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { selected: tempo },
            multiplier: { selectedStagger: staggerScale },
          },
          semantic: {
            motion: {
              tempo: "$atomic.tempo.selected",
              staggerScale: "$atomic.multiplier.selectedStagger",
            },
          },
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

test("work decomposition guards reveal easing across layouts and admits extreme tempo and stagger", () => {
  const stripsInput: Input = {
    ...stockContracts[preset].defaultInput,
    showEffortValues: false,
    partitionLayout: "strips",
  };
  const overshootSource = _patchRevealOvershoot();
  const overshootReport = fixtures.report(preset, stripsInput, overshootSource);
  assert.equal(overshootReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      overshootReport,
      "parentLabel",
      "motion.reveal.easing",
    ) &&
      _hasUnsupportedGeometry(
        overshootReport,
        "groupingLabel",
        "motion.reveal.easing",
      ) &&
      _hasUnsupportedGeometry(
        overshootReport,
        "unitLabel",
        "motion.reveal.easing",
      ),
    JSON.stringify(overshootReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stripsInput, overshootSource, 124);
  });

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach(({ tempo, staggerScale }) => {
    const source = _patchTempoStagger(tempo, staggerScale);
    const report = fixtures.report(preset, stripsInput, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [24, 105, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, stripsInput, source, frame);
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

test("work decomposition attributes rough box on slab-adjacent slots while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSketchProfile("box"),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "parentLabel", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "unitLabel", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "totalEffort", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBoxReport, "groupingLabel", "sketch.box") &&
      !_hasUnsupportedGeometry(
        roughBoxReport,
        "workItems.0.label",
        "sketch.box",
      ),
    JSON.stringify(roughBoxReport.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 124);
  });
});

test("work decomposition attributes rough shape on bracket- and leader-adjacent slots", () => {
  const input = stockContracts[preset].defaultInput;
  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSketchProfile("shape"),
  );
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "parentLabel", "sketch.shape") &&
      _hasUnsupportedGeometry(roughShapeReport, "unitLabel", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "workItems.0.label",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "groupingLabel",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
});
