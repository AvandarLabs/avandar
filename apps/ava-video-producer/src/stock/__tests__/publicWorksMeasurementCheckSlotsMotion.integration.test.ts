/** Public Works Measurement Check motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PublicWorksMeasurementCheck/PublicWorksMeasurementCheck.schema";

const preset = "public-works-measurement-check";

function _createClearInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    observers: [
      { ...base.observers[0], label: "" },
      { ...base.observers[1], label: "" },
    ],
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

function _patchOvershoot(kind: "travel" | "reveal"): VideoThemeSource {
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
              travel: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("public works measurement check guards travel and reveal easing while admitting valid tempo", () => {
  const clearInput = _createClearInput();
  (["travel", "reveal"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, clearInput, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "specification.unit",
        `motion.${kind}.easing`,
      ) &&
        _hasUnsupportedGeometry(
          report,
          "labels.difference",
          `motion.${kind}.easing`,
        ),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, clearInput, source, 120);
    });
  });

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, clearInput, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [20, 72, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, clearInput, source, frame);
      });
    });
  });
});

test("public works measurement check attributes rough box and rough shape honestly while admitting Classic", () => {
  const clearInput = _createClearInput();
  const roughBox = fixtures.report(
    preset,
    clearInput,
    _patchRoughSketch("box"),
  );
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "specification.unit", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBox,
        "observation.sourceLabel",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(roughBox, "labels.example", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "observers.0.label", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );
  const roughShape = fixtures.report(
    preset,
    clearInput,
    _patchRoughSketch("shape"),
  );
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "observers.0.label", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShape,
        "observers.1.label",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(roughShape, "labels.example", "sketch.shape") &&
      !_hasUnsupportedGeometry(
        roughShape,
        "specification.unit",
        "sketch.shape",
      ),
    JSON.stringify(roughShape.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(
    fixtures.report(preset, stockContracts[preset].defaultInput, classicExtreme)
      .ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(
      preset,
      stockContracts[preset].defaultInput,
      classicExtreme,
      120,
    );
  });
});
