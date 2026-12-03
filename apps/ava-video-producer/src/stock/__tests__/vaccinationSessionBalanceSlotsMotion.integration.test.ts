/** Vaccination Session Balance motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/VaccinationSessionBalance/VaccinationSessionBalance.schema";

const preset = "vaccination-session-balance";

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
  kind: "entrance" | "reveal" | "travel",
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
              entrance: { easing: "$atomic.easing.overshoot" },
              reveal: { easing: "$atomic.easing.overshoot" },
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

function _assertCurveOvershoot(
  input: Readonly<Input>,
  curve: readonly [number, number, number, number],
): void {
  const checks: ReadonlyArray<
    readonly ["entrance" | "reveal" | "travel", string]
  > = [
    ["entrance", "copy.opening"],
    ["travel", "copy.remaining"],
    ["reveal", "copy.remaining"],
  ];
  checks.forEach(([kind, targetSlotId]) => {
    const report = fixtures.report(preset, input, _patchOvershoot(kind, curve));
    const field = `motion.${kind}.easing`;
    assert.ok(
      _hasUnsupportedGeometry(report, targetSlotId, field) &&
        !_hasUnsupportedGeometry(report, "sceneLabel", field),
    );
  });
}

test("vaccination session guards positive and negative entrance, reveal, and travel overshoot", () => {
  const input = stockContracts[preset].defaultInput;
  const curves: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ];
  curves.forEach((curve) => {
    _assertCurveOvershoot(input, curve);
  });
});

function _patchCombinedRoughAndOvershoot(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
          semantic: {
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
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

test("vaccination session evaluates tempos accurately and spares blank slots under rough sketch and overshoot", () => {
  const base = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.report(preset, base, _patchTempo(0.8)).issues.map(prop("slotId")),
    ["recipients.1.label"],
  );
  [1.2, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, base, source).ok, true);
    assert.doesNotThrow(() => {
      return fixtures.render(preset, base, source, 120);
    });
  });
  const blankInput: Input = {
    ...base,
    recipients: base.recipients.map((recipient, index) => {
      return index === 0 ? { ...recipient, label: "" } : recipient;
    }),
    copy: { ...base.copy, opening: " " },
  };
  const blankIds = new Set(["copy.opening", "recipients.0.label"]);
  assert.deepEqual(
    fixtures
      .report(preset, blankInput, _patchCombinedRoughAndOvershoot())
      .issues.filter((issue) => {
        return blankIds.has(issue.slotId);
      }),
    [],
  );
});

function _assertRoughSketchCase(
  input: Readonly<Input>,
  kind: "box" | "shape",
  expectedSlots: readonly string[],
  exemptSlots: readonly string[],
): void {
  const report = fixtures.report(preset, input, _patchRoughSketch(kind));
  const field = `sketch.${kind}`;
  assert.equal(report.ok, false);
  expectedSlots.forEach((slotId) => {
    assert.ok(_hasUnsupportedGeometry(report, slotId, field), slotId);
  });
  exemptSlots.forEach((slotId) => {
    assert.equal(_hasUnsupportedGeometry(report, slotId, field), false, slotId);
  });
}

test("vaccination session attributes rough box and rough shape differentially while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  _assertRoughSketchCase(
    input,
    "box",
    ["recipients.0.label", "copy.administered"],
    ["sceneLabel"],
  );
  _assertRoughSketchCase(
    input,
    "shape",
    ["copy.opening", "copy.discarded"],
    ["copy.remaining", "sceneLabel"],
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 120);
  });
});
