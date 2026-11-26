/** Outreach Household Revisits motion, tempo, and sketch geometry checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SuppressionReconnectClinicRevisitsFixtures as fixtures } from "./SuppressionReconnectClinicRevisitsFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "outreach-household-revisits";
const OVERSHOOTS = [
  ["positive", [0.3, 2, 0.6, 2]],
  ["negative", [0.3, -1, 0.6, -1]],
] as const;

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

function _patchTravelOvershoot(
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
              travel: { easing: "$atomic.easing.overshoot" },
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

function _patchSketch(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _createClassicExtreme(): VideoThemeSource {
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
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("outreach household revisits guards positive and negative worker travel overshoot", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  OVERSHOOTS.forEach(([direction, bezier]) => {
    const overshootReport = fixtures.report(
      preset,
      defaultInput,
      _patchTravelOvershoot(bezier),
    );
    assert.equal(overshootReport.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        overshootReport,
        "copy.map",
        "motion.travel.easing",
      ) &&
        _hasUnsupportedGeometry(
          overshootReport,
          "ledger.visits.value",
          "motion.travel.easing",
        ) &&
        !_hasUnsupportedGeometry(
          overshootReport,
          "ledger.denominator.value",
          "motion.travel.easing",
        ),
      `${direction}:${JSON.stringify(overshootReport.issues)}`,
    );
  });
});

test("outreach household revisits admits slower and faster valid tempos", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, defaultInput, source).ok, true);
    assert.doesNotThrow(() => {
      return fixtures.render(preset, defaultInput, source, 72);
    });
  });
});

test("outreach household revisits attributes rough shape differentially and admits rough box and Classic", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const shapeReport = fixtures.report(
    preset,
    defaultInput,
    _patchSketch("shape"),
  );
  assert.equal(shapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      shapeReport,
      "households.0.mapIndex",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        shapeReport,
        "households.0.listIndex",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        shapeReport,
        "households.0.label",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(shapeReport, "sceneLabel", "sketch.shape") &&
      !_hasUnsupportedGeometry(
        shapeReport,
        "ledger.visits.value",
        "sketch.shape",
      ),
    JSON.stringify(shapeReport.issues),
  );
  assert.equal(
    fixtures.report(preset, defaultInput, _patchSketch("box")).ok,
    true,
  );
  const classicExtreme = _createClassicExtreme();
  assert.equal(fixtures.report(preset, defaultInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, defaultInput, classicExtreme, 72);
  });
});
