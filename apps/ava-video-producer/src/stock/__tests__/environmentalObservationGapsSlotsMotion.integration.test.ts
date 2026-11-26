/** Environmental Observation Gaps motion easing, tempo, and rough checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ContourDoseObservationGlobeFixtures as fixtures } from "./ContourDoseObservationGlobeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/EnvironmentalObservationGaps/EnvironmentalObservationGaps.schema";

const preset = "environmental-observation-gaps";

function _createClearInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    decision: { actorLabel: "area crew", actionLabel: "scan area" },
  };
}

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

function _patchEasing(
  kind: "travel" | "reveal",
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
              travel: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

const OVERSHOOT_CURVES = [
  [0.3, 2, 0.6, 2],
  [0.3, -1, 0.6, -1],
] as const;

test("environmental observation gaps guards positive and negative travel overshoot", () => {
  const input = _createClearInput();
  OVERSHOOT_CURVES.forEach((curve) => {
    const travelReport = fixtures.report(
      preset,
      input,
      _patchEasing("travel", curve),
    );
    assert.equal(travelReport.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        travelReport,
        "cells.0.label",
        "motion.travel.easing",
      ) &&
        !_hasUnsupportedGeometry(
          travelReport,
          "copy.observed",
          "motion.travel.easing",
        ),
      JSON.stringify(travelReport.issues),
    );
  });
});

test("environmental observation gaps guards positive and negative reveal overshoot differentially", () => {
  const input = _createClearInput();
  OVERSHOOT_CURVES.forEach((curve) => {
    const revealReport = fixtures.report(
      preset,
      input,
      _patchEasing("reveal", curve),
    );
    assert.equal(revealReport.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        revealReport,
        "copy.disclaimer",
        "motion.reveal.easing",
      ) &&
        !_hasUnsupportedGeometry(
          revealReport,
          "copy.observed",
          "motion.reveal.easing",
        ) &&
        !_hasUnsupportedGeometry(
          revealReport,
          "cells.0.label",
          "motion.reveal.easing",
        ),
      JSON.stringify(revealReport.issues),
    );
  });
});

test("environmental observation gaps admits slow and fast tempo scaling", () => {
  const input = _createClearInput();
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [24, 65, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("environmental observation gaps attributes rough box and rough shape differentially", () => {
  const input = _createClearInput();
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchRoughSketch("box"),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "cells.0.label", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBoxReport, "copy.observed", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBoxReport, "metric.label", "sketch.box"),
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
      "copy.disclaimer",
      "sketch.shape",
    ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "copy.observed",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
});

test("environmental observation gaps clears globe rough-shape in schematic mode and admits Classic", () => {
  const input = _createClearInput();
  const schematicOnlyReport = fixtures.report(
    preset,
    { ...input, context: "schematic-tile", fieldChecks: [] },
    _patchRoughSketch("shape"),
  );
  assert.ok(
    !_hasUnsupportedGeometry(
      schematicOnlyReport,
      "copy.disclaimer",
      "sketch.shape",
    ),
    JSON.stringify(schematicOnlyReport.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 75);
  });
});
