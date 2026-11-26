/** Population Normalized Map motion easing, tempo, and rough-profile checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/PopulationNormalizedMap/PopulationNormalizedMap.schema";

const preset = "population-normalized-map";
const OVERSHOOT_CURVES: ReadonlyArray<
  readonly [number, number, number, number]
> = [
  [0.3, 2, 0.6, 2],
  [0.3, -1, 0.6, -1],
];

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
  kind: "travel" | "entrance" | "reveal",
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
              entrance: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("population normalized map guards positive and negative overshoot differentially by obstacle motion", () => {
  const input = stockContracts[preset].fixtures[2].input;
  const expectedByKind = {
    travel: "rateBase.normalized",
    entrance: "zones.0.label",
    reveal: "zones.0.records",
  } as const;
  (["travel", "entrance", "reveal"] as const).forEach((kind) => {
    OVERSHOOT_CURVES.forEach((curve) => {
      const source = _patchOvershoot(kind, curve);
      const report = fixtures.report(preset, input, source);
      assert.equal(report.ok, false);
      assert.ok(
        _hasUnsupportedGeometry(
          report,
          expectedByKind[kind],
          `motion.${kind}.easing`,
        ) &&
          !_hasUnsupportedGeometry(
            report,
            "copy.context",
            `motion.${kind}.easing`,
          ) &&
          !_hasUnsupportedGeometry(
            report,
            "copy.records",
            `motion.${kind}.easing`,
          ),
        `${kind}/${curve}:${JSON.stringify(report.issues)}`,
      );
      assert.throws(() => {
        return fixtures.render(preset, input, source, 72);
      });
    });
  });
});

test("population normalized map admits valid tempo and skips diagnostics on blank labels", () => {
  const base = stockContracts[preset].defaultInput;
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, base, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 72, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, base, source, frame);
      });
    });
  });
  const blankInput: Input = {
    ...base,
    copy: { ...base.copy, records: "   " },
  };
  const roughShape = fixtures.report(
    preset,
    blankInput,
    _patchRoughSketch("shape"),
  );
  assert.equal(
    roughShape.issues.some((issue) => {
      return issue.slotId === "copy.records";
    }),
    false,
  );
});

test("population normalized map attributes rough shape differentially without false rough-box rejections", () => {
  const input = stockContracts[preset].fixtures[2].input;
  const roughBox = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(roughBox.ok, true, JSON.stringify(roughBox.issues));
  const roughShape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShape,
      "rateBase.normalized",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(roughShape, "zones.0.label", "sketch.shape") &&
      _hasUnsupportedGeometry(roughShape, "copy.records", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughShape, "copy.context", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughShape, "copy.legend", "sketch.shape"),
    JSON.stringify(roughShape.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 72);
  });
});
