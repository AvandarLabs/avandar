/** Public Works Measurement Check motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PublicWorksMeasurementCheck/PublicWorksMeasurementCheck.schema";

const preset = "public-works-measurement-check";
const OVERSHOOT_CURVES: ReadonlyArray<
  readonly [number, number, number, number]
> = [
  [0.3, 2, 0.6, 2],
  [0.3, -1, 0.6, -1],
];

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

function _patchOvershoot(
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

test("public works measurement check guards positive and negative travel/reveal overshoot differentially", () => {
  const clearInput = _createClearInput();
  const expectedByKind = {
    travel: "difference.value",
    reveal: "labels.difference",
  } as const;
  (["travel", "reveal"] as const).forEach((kind) => {
    OVERSHOOT_CURVES.forEach((curve) => {
      const source = _patchOvershoot(kind, curve);
      const report = fixtures.report(preset, clearInput, source);
      assert.equal(report.ok, false);
      assert.ok(
        _hasUnsupportedGeometry(
          report,
          expectedByKind[kind],
          `motion.${kind}.easing`,
        ) &&
          !_hasUnsupportedGeometry(
            report,
            "labels.example",
            `motion.${kind}.easing`,
          ) &&
          !_hasUnsupportedGeometry(
            report,
            "labels.specification",
            `motion.${kind}.easing`,
          ),
        `${kind}/${curve}:${JSON.stringify(report.issues)}`,
      );
      assert.throws(() => {
        return fixtures.render(preset, clearInput, source, 120);
      });
    });
  });
});

test("public works measurement check admits valid tempo and skips diagnostics on blank observers", () => {
  const clearInput = _createClearInput();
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
  const roughShape = fixtures.report(
    preset,
    clearInput,
    _patchRoughSketch("shape"),
  );
  assert.equal(
    roughShape.issues.some((issue) => {
      return (
        issue.slotId === "observers.0.label" ||
        issue.slotId === "observers.1.label"
      );
    }),
    false,
  );
});

function _createWideSpanInput(): Input {
  const clearInput = _createClearInput();
  return {
    ...clearInput,
    specification: {
      ...clearInput.specification,
      length: 8,
      unit: "WWWWWWWWWWWWWWWWWW",
    },
  };
}

test("public works measurement check attributes rough box and rough shape differentially", () => {
  const wideSpanInput = _createWideSpanInput();
  const roughBox = fixtures.report(
    preset,
    wideSpanInput,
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
      !_hasUnsupportedGeometry(roughBox, "labels.example", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );
  const roughShape = fixtures.report(
    preset,
    wideSpanInput,
    _patchRoughSketch("shape"),
  );
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "labels.difference", "sketch.shape") &&
      _hasUnsupportedGeometry(roughShape, "difference.value", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughShape, "labels.example", "sketch.shape") &&
      !_hasUnsupportedGeometry(
        roughShape,
        "specification.unit",
        "sketch.shape",
      ),
    JSON.stringify(roughShape.issues),
  );
});

test("public works measurement check admits extreme theme combinations on Classic", () => {
  const classicExtreme = _createClassicExtremeTheme();
  const defaultInput = stockContracts[preset].defaultInput;
  assert.equal(fixtures.report(preset, defaultInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, defaultInput, classicExtreme, 120);
  });
});
