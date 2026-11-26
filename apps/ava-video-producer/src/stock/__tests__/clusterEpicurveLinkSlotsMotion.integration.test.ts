/** Cluster Epicurve Link easing, tempo, rough-box, and rough-shape checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "cluster-epicurve-link";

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
  kind: "reveal" | "travel",
  bezier: readonly [number, number, number, number],
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [...bezier] } },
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
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("cluster epicurve link guards positive and negative easing overshoot on lifted copies while admitting tempo", () => {
  const input = stockContracts[preset].defaultInput;
  (["travel", "reveal"] as const).forEach((kind) => {
    (
      [
        [0.3, 2, 0.6, 2],
        [0.3, -1, 0.6, -1],
      ] as const
    ).forEach((bezier) => {
      const source = _patchOvershoot(kind, bezier);
      const report = fixtures.report(preset, input, source);
      assert.equal(report.ok, false);
      assert.ok(
        _hasUnsupportedGeometry(
          report,
          "cases.0.lifted",
          `motion.${kind}.easing`,
        ) &&
          !_hasUnsupportedGeometry(
            report,
            "copy.context",
            `motion.${kind}.easing`,
          ),
        `${kind}:${JSON.stringify(report.issues)}`,
      );
      assert.throws(() => {
        return fixtures.render(preset, input, source, 60);
      });
    });
  });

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

test("cluster epicurve link attributes rough box and rough shape differentially and admits Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(preset, input, _patchSketchProfile("box"));
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "cases.0.key", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "cases.0.label", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "cases.0.segment", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "copy.unit", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "copy.context", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );

  const roughShape = fixtures.report(
    preset,
    input,
    _patchSketchProfile("shape"),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "copy.map", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShape,
        "histogram.bins.0.axis",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(roughShape, "cases.0.lifted", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughShape, "cases.0.segment", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughShape, "copy.context", "sketch.shape"),
    JSON.stringify(roughShape.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 60);
  });
});

test("cluster epicurve link attributes travel overshoot to exposed map and curve headers on a 12-case stack", () => {
  const denseBase = stockContracts[preset].fixtures[2].input;
  const stackedInput = {
    ...denseBase,
    cases: denseBase.cases.map((record) => {
      return { ...record, x: 50, y: 0, onsetBinId: denseBase.timeBins[0].id };
    }),
    investigationCaseIds: [denseBase.cases[11].id],
  };
  const travelOvershoot = _patchOvershoot("travel", [0.3, 2, 0.6, 2]);
  const stackedReport = fixtures.report(preset, stackedInput, travelOvershoot);
  assert.equal(stackedReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      stackedReport,
      "copy.map",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        stackedReport,
        "copy.curve",
        "motion.travel.easing",
      ) &&
      !_hasUnsupportedGeometry(
        stackedReport,
        "copy.context",
        "motion.travel.easing",
      ),
    JSON.stringify(stackedReport.issues),
  );

  const defaultReport = fixtures.report(
    preset,
    stockContracts[preset].defaultInput,
    travelOvershoot,
  );
  assert.ok(
    !_hasUnsupportedGeometry(defaultReport, "copy.map", "motion.travel.easing"),
    JSON.stringify(defaultReport.issues),
  );
});
