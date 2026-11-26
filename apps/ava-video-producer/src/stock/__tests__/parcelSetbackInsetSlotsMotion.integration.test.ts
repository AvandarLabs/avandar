/** Parcel Setback Inset motion easing, tempo, and rough-profile checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/ParcelSetbackInset/ParcelSetbackInset.schema";

const preset = "parcel-setback-inset";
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

function _createHighFootprintInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    setback: 0,
    parcels: [
      { ...base.parcels[0], x: 5, y: 0, width: 35, height: 60 },
      base.parcels[1],
    ],
    placement: { parcelId: "a", centerX: 22.5, centerY: 12 },
    copy: { ...base.copy, parcel: "Original parcel footprint span" },
  };
}

test("parcel setback inset guards positive and negative travel/reveal overshoot differentially", () => {
  const input = _createHighFootprintInput();
  (["travel", "reveal"] as const).forEach((kind) => {
    OVERSHOOT_CURVES.forEach((curve) => {
      const source = _patchOvershoot(kind, curve);
      const report = fixtures.report(preset, input, source);
      assert.equal(report.ok, false);
      assert.ok(
        _hasUnsupportedGeometry(
          report,
          "copy.parcel",
          `motion.${kind}.easing`,
        ) &&
          !_hasUnsupportedGeometry(
            report,
            "copy.clearance",
            `motion.${kind}.easing`,
          ) &&
          !_hasUnsupportedGeometry(report, "setback", `motion.${kind}.easing`),
        `${kind}/${curve}:${JSON.stringify(report.issues)}`,
      );
      assert.throws(() => {
        return fixtures.render(preset, input, source, 84);
      });
    });
  });
});

test("parcel setback inset admits valid tempo scaling and skips diagnostics on blank labels", () => {
  const base = stockContracts[preset].defaultInput;
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, base, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [36, 84, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, base, source, frame);
      });
    });
  });
  const blankParcel: Input = {
    ..._createHighFootprintInput(),
    copy: { ...base.copy, parcel: "   " },
  };
  const roughBox = fixtures.report(
    preset,
    blankParcel,
    _patchRoughSketch("box"),
  );
  const overshoot = fixtures.report(
    preset,
    blankParcel,
    _patchOvershoot("travel", [0.3, 2, 0.6, 2]),
  );
  assert.equal(
    roughBox.issues.some((issue) => {
      return issue.slotId === "copy.parcel";
    }),
    false,
  );
  assert.equal(
    overshoot.issues.some((issue) => {
      return issue.slotId === "copy.parcel";
    }),
    false,
  );
});

function _createShieldedZeroSetbackInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    setback: 0,
    showDimensions: false,
    parcels: [
      { id: "a", label: "Parcel A", x: 10, y: 10, width: 60, height: 80 },
    ],
    structure: { label: "Demo pavilion", width: 14, height: 10 },
    placement: { parcelId: "a", centerX: 40, centerY: 40 },
  };
}

test("parcel setback inset spares static-shielded slots under positive overshoot and flags negative inset expansion", () => {
  const positiveTravel = _patchOvershoot("travel", [0.3, 2, 0.6, 2]);
  const negativeTravel = _patchOvershoot("travel", [0.3, -1, 0.6, -1]);
  const shieldedReport = fixtures.report(
    preset,
    _createShieldedZeroSetbackInput(),
    positiveTravel,
  );
  assert.equal(shieldedReport.ok, true, JSON.stringify(shieldedReport.issues));
  const defaultInput = stockContracts[preset].defaultInput;
  const positiveDefault = fixtures.report(preset, defaultInput, positiveTravel);
  assert.equal(
    positiveDefault.ok,
    true,
    JSON.stringify(positiveDefault.issues),
  );
  const negativeDefault = fixtures.report(preset, defaultInput, negativeTravel);
  assert.equal(negativeDefault.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      negativeDefault,
      "structure.label",
      "motion.travel.easing",
    ) &&
      !_hasUnsupportedGeometry(
        negativeDefault,
        "copy.clearance",
        "motion.travel.easing",
      ),
    JSON.stringify(negativeDefault.issues),
  );
});

test("parcel setback inset attributes rough box and rough shape differentially while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "structure.label", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "copy.clearance", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "parcels.0.label", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );
  const roughShape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "copy.parcel", "sketch.shape") &&
      _hasUnsupportedGeometry(roughShape, "parcels.1.label", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughShape, "copy.clearance", "sketch.shape"),
    JSON.stringify(roughShape.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 84);
  });
});
