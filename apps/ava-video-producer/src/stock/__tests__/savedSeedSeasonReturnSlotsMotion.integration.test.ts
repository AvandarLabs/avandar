/** Saved Seed Season Return motion easing, tempo, and rough-profile checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SeedSchoolWorkshopShelterFixtures as fixtures } from "./SeedSchoolWorkshopShelterFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SavedSeedSeasonReturn/SavedSeedSeasonReturn.schema";

const preset = "saved-seed-season-return";

function _hasUnsupported(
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
  kind: "travel" | "entrance",
  curve: readonly [number, number, number, number],
  heavyFurrow = false,
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            easing: { overshoot: [...curve] },
            ...(heavyFurrow
              ? { strokeWidth: { wide: 12 }, multiplier: { wide: 3 } }
              : {}),
          },
          semantic: {
            ...(heavyFurrow
              ? {
                  stroke: {
                    default: "$atomic.strokeWidth.wide",
                    scale: "$atomic.multiplier.wide",
                  },
                }
              : {}),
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
            },
          },
        },
      },
    },
  });
}

function _assertSavedSeedTempos(base: Readonly<Input>): void {
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, base, source).ok, true);
    [6, 30, 86, 112, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, base, source, frame);
      });
    });
  });
}

test("saved-seed-season-return guards positive and negative overshoot differentially and admits tempos", () => {
  const base = stockContracts[preset].defaultInput;
  const curves: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ];
  curves.forEach((curve) => {
    const travel = fixtures.report(
      preset,
      base,
      _patchOvershoot("travel", curve),
    );
    assert.equal(travel.ok, false);
    assert.ok(
      _hasUnsupported(travel, "seasons.harvestLabel", "motion.travel.easing") &&
        !_hasUnsupported(travel, "evidenceLabel", "motion.travel.easing") &&
        !_hasUnsupported(travel, "quantities.0", "motion.travel.easing"),
    );
  });
  const entranceReport = fixtures.report(
    preset,
    base,
    _patchOvershoot("entrance", [0.3, -1, 0.6, -1], true),
  );
  assert.ok(
    _hasUnsupported(
      entranceReport,
      "balanceLabels.storageLoss",
      "motion.entrance.easing",
    ) &&
      !_hasUnsupported(
        entranceReport,
        "evidenceLabel",
        "motion.entrance.easing",
      ),
  );
  _assertSavedSeedTempos(base);
});

test("saved-seed-season-return spares whitespace slots under rough sketch and overshoot", () => {
  const base = stockContracts[preset].defaultInput;
  const blankInput: Input = {
    ...base,
    seasons: { harvestLabel: " ", storageLabel: " ", plantingLabel: " " },
    balanceLabels: { ...base.balanceLabels, sown: " " },
  };
  const source = fixtures.patchTheme({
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
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
  const blankIds = new Set(["seasons.harvestLabel", "balanceLabels.sown"]);
  const report = fixtures.report(preset, blankInput, source);
  assert.deepEqual(
    report.issues.filter((issue) => {
      return blankIds.has(issue.slotId);
    }),
    [],
  );
});

test("saved-seed-season-return attributes rough box and rough shape differentially while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasUnsupported(roughBox, "balanceLabels.sown", "sketch.box") &&
      !_hasUnsupported(roughBox, "evidenceLabel", "sketch.box") &&
      !_hasUnsupported(roughBox, "quantities.0", "sketch.box"),
  );
  const roughShape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupported(roughShape, "crop.label", "sketch.shape") &&
      _hasUnsupported(roughShape, "balanceLabels.currentUse", "sketch.shape") &&
      !_hasUnsupported(roughShape, "quantities.0", "sketch.shape"),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 86);
  });
});
