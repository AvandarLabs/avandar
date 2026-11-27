/** Specimen Aliquot Balance motion easing, tempo, and rough-profile checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SpecimenAliquotBalance/SpecimenAliquotBalance.schema";

const preset = "specimen-aliquot-balance";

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
              entrance: { easing: "$atomic.easing.overshoot" },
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
            sketch: { shape: "$sketch.profile.rough" },
            stroke: { scale: "$atomic.multiplier.triple" },
            motion: {
              easingProfile: "authored",
              tempo: "$atomic.tempo.slow",
              reveal: { easing: "$atomic.easing.overshoot" },
              entrance: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("specimen aliquot balance guards positive and negative entrance overshoot differentially and admits tempos", () => {
  const input = stockContracts[preset].defaultInput;
  const curves: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ];
  curves.forEach((curve) => {
    const source = _patchOvershoot(curve);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "parent.volume",
        "motion.entrance.easing",
      ) &&
        _hasUnsupportedGeometry(
          report,
          "ledger.transferred",
          "motion.entrance.easing",
        ) &&
        !_hasUnsupportedGeometry(
          report,
          "sceneLabel",
          "motion.entrance.easing",
        ) &&
        !_hasUnsupportedGeometry(report, "equation", "motion.entrance.easing"),
      JSON.stringify(report.issues),
    );
    assert.throws(() => {
      return fixtures.render(preset, input, source, 150);
    });
  });

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, input, source).ok, true);
    [0, 36, 72, 108, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("specimen aliquot balance spares whitespace slots under rough shape and entrance overshoot", () => {
  const base = stockContracts[preset].defaultInput;
  const blankInput: Input = {
    ...base,
    unitLabel: " ",
    parent: { ...base.parent, label: "" },
  };
  const source = fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
          semantic: {
            sketch: { shape: "$sketch.profile.rough" },
            motion: {
              easingProfile: "authored",
              entrance: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
  const blankIds = new Set(["unitLabel", "parent.label"]);
  const report = fixtures.report(preset, blankInput, source);
  assert.deepEqual(
    report.issues.filter((issue) => {
      return blankIds.has(issue.slotId);
    }),
    [],
  );
});

test("specimen aliquot balance attributes rough-shape differentially while admitting rough-box and Classic extreme", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
      },
    },
  });
  assert.equal(fixtures.report(preset, input, roughBox).ok, true);

  const roughShape = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
  const shapeReport = fixtures.report(preset, input, roughShape);
  assert.equal(shapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(shapeReport, "unitLabel", "sketch.shape") &&
      _hasUnsupportedGeometry(shapeReport, "parent.volume", "sketch.shape") &&
      !_hasUnsupportedGeometry(shapeReport, "sceneLabel", "sketch.shape") &&
      !_hasUnsupportedGeometry(shapeReport, "equation", "sketch.shape"),
    JSON.stringify(shapeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, roughShape, 150);
  });

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 150);
  });
});
