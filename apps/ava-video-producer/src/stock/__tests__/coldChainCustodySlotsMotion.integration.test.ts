/** Cold Chain Custody easing, tempo, rough-box, and rough-shape checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ColdChainCustody/ColdChainCustody.schema";

const preset = "cold-chain-custody";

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
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("cold chain custody guards positive and negative travel overshoot while admitting tempo scaling", () => {
  const input = stockContracts[preset].defaultInput;
  (
    [
      [0.3, 2, 0.6, 2],
      [0.3, -1, 0.6, -1],
    ] as const
  ).forEach((bezier) => {
    const source = _patchTravelOvershoot(bezier);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "crates.0.label",
        "motion.travel.easing",
      ) &&
        _hasUnsupportedGeometry(
          report,
          "crates.0.id",
          "motion.travel.easing",
        ) &&
        !_hasUnsupportedGeometry(
          report,
          "copy.arrival",
          "motion.travel.easing",
        ),
      JSON.stringify(report.issues),
    );
    assert.throws(() => {
      return fixtures.render(preset, input, source, 82);
    });
  });

  [0.8, 1.5].forEach((tempo) => {
    const tempoSource = _patchTempo(tempo);
    const tempoReport = fixtures.report(preset, input, tempoSource);
    assert.equal(tempoReport.ok, true, JSON.stringify(tempoReport.issues));
    [32, 82, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, tempoSource, frame);
      });
    });
  });
});

function _assertRoughShapeByMode(globeInput: Readonly<Input>): void {
  const schematicInput: Input = {
    ...globeInput,
    geographyMode: "schematic-only",
  };
  const roughShapeGlobe = fixtures.report(
    preset,
    globeInput,
    _patchSketchProfile("shape"),
  );
  const roughShapeSchematic = fixtures.report(
    preset,
    schematicInput,
    _patchSketchProfile("shape"),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughShapeGlobe, "sceneLabel", "sketch.shape") &&
      !_hasUnsupportedGeometry(
        roughShapeSchematic,
        "sceneLabel",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(roughShapeGlobe, "copy.logged", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughShapeGlobe, "copy.arrival", "sketch.shape"),
    JSON.stringify(roughShapeGlobe.issues),
  );
}

test("cold chain custody attributes rough box and rough shape differentially by mode and admits Classic", () => {
  const globeInput = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(
    preset,
    globeInput,
    _patchSketchProfile("box"),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "copy.acknowledged", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "crates.0.id", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "crates.0.label", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "copy.arrival", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );

  _assertRoughShapeByMode(globeInput);

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, globeInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, globeInput, classicExtreme, 82);
  });
});

test("cold chain custody attributes exposed arrival copy when intervening legend captions are whitespace", () => {
  const base = stockContracts[preset].defaultInput;
  const exposedArrivalInput: Input = {
    ...base,
    showLedger: false,
    copy: {
      ...base.copy,
      acknowledged: " ",
      receiptMissing: " ",
      sealIntact: " ",
      sealBroken: " ",
      sealUnknown: " ",
    },
  };
  const roughBox = fixtures.report(
    preset,
    exposedArrivalInput,
    _patchSketchProfile("box"),
  );
  const roughShape = fixtures.report(
    preset,
    exposedArrivalInput,
    _patchSketchProfile("shape"),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "copy.arrival", "sketch.box") &&
      _hasUnsupportedGeometry(roughShape, "copy.arrival", "sketch.shape"),
    JSON.stringify({ box: roughBox.issues, shape: roughShape.issues }),
  );
});

function _hasHeightOverflow(report: TextFitReport, slotId: string): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === "height-overflow";
  });
}

function _createRibbonStopCollisionInput(showIdentityRibbon: boolean): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    crates: [{ ...base.crates[0], id: "CRATE-01" }],
    showMonitoring: false,
    showLedger: false,
    showIdentityRibbon,
    stops: [
      base.stops[0],
      { ...base.stops[1], label: "WWWWWWWWW WWWWWWWW gg" },
      { ...base.stops[2], label: "WWWWWWWWWWWWWW WWWWWWWgg" },
    ],
  };
}

test("cold chain custody clears stop labels against moving crate identity ribbons with travel attribution", () => {
  const source = fixtures.patchDataText({
    font: "inter",
    weight: 700,
    lineHeight: 4.2,
    letterSpacing: 0.4,
  });
  const hiddenInput = _createRibbonStopCollisionInput(false);
  const visibleInput = _createRibbonStopCollisionInput(true);
  assert.equal(fixtures.report(preset, hiddenInput, source).ok, true);

  const failReport = fixtures.report(preset, visibleInput, source);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasHeightOverflow(failReport, "stops.1.label") &&
      _hasHeightOverflow(failReport, "stops.2.label") &&
      _hasHeightOverflow(failReport, "crates.0.id"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, visibleInput, source, 150);
  }, /stops\.[12]\.label|crates\.0\.id/);

  const overshoot = fixtures.report(
    preset,
    stockContracts[preset].defaultInput,
    _patchTravelOvershoot([0.3, 2, 0.6, 2]),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      overshoot,
      "stops.1.label",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        overshoot,
        "stops.2.label",
        "motion.travel.easing",
      ),
    JSON.stringify(overshoot.issues),
  );
});
