/** Street Shade Installation motion easing, tempo, and rough-profile checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/StreetShadeInstallation/StreetShadeInstallation.schema";

const preset = "street-shade-installation";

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
  curve: readonly [number, number, number, number],
  heavyHairline = false,
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            easing: { overshoot: [...curve] },
            ...(heavyHairline ? { strokeWidth: { wide: 6 } } : {}),
          },
          semantic: {
            ...(heavyHairline
              ? { stroke: { hairline: "$atomic.strokeWidth.wide" } }
              : {}),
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

function _assertShadeTempos(base: Readonly<Input>): void {
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, base, source).ok, true);
    [0, 36, 66, 96, 108, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, base, source, frame);
      });
    });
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

function _assertTravelReport(
  input: Readonly<Input>,
  source: VideoThemeSource,
  expectedSlot: string,
): void {
  const report = fixtures.report(preset, input, source);
  assert.ok(
    _hasUnsupportedGeometry(report, expectedSlot, "motion.travel.easing") &&
      !_hasUnsupportedGeometry(report, "copy.map", "motion.travel.easing") &&
      !_hasUnsupportedGeometry(
        report,
        "copy.disclaimer",
        "motion.travel.easing",
      ),
  );
}

test("street shade installation guards positive and negative travel overshoot differentially and admits tempos", () => {
  const base = stockContracts[preset].defaultInput;
  const curves: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ];
  curves.forEach((curve) => {
    _assertTravelReport(base, _patchTravelOvershoot(curve, true), "copy.added");
  });
  const leftEdgeInput: Input = {
    ...base,
    zones: base.zones.map((zone, index) => {
      return index === 0 ? { ...zone, existingShadeM2: 0 } : zone;
    }),
  };
  _assertTravelReport(
    leftEdgeInput,
    _patchTravelOvershoot([0.3, -1, 0.6, -1]),
    "zones.0.label",
  );
  _assertShadeTempos(base);
});

test("street shade installation spares whitespace slots under rough sketch and travel overshoot", () => {
  const base = stockContracts[preset].defaultInput;
  const blankInput: Input = {
    ...base,
    copy: { ...base.copy, added: " " },
    zones: base.zones.map((zone, index) => {
      return index === 0 ? { ...zone, label: " " } : zone;
    }),
  };
  const source = fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            strokeWidth: { wide: 6 },
            easing: { overshoot: [0.3, 2, 0.6, 2] },
          },
          semantic: {
            stroke: { hairline: "$atomic.strokeWidth.wide" },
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
  const blankIds = new Set(["copy.added", "zones.0.label"]);
  assert.deepEqual(
    fixtures.report(preset, blankInput, source).issues.filter((issue) => {
      return blankIds.has(issue.slotId);
    }),
    [],
  );
});

test("street shade installation attributes rough-box and rough-shape differentially while admitting Classic extreme", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const zeroAddedInput = stockContracts[preset].fixtures[5].input;
  const roughBox = _patchRoughSketch("box");
  [defaultInput, zeroAddedInput].forEach((input) => {
    const boxReport = fixtures.report(preset, input, roughBox);
    assert.ok(
      _hasUnsupportedGeometry(boxReport, "zones.0.label", "sketch.box") &&
        !_hasUnsupportedGeometry(boxReport, "copy.map", "sketch.box") &&
        !_hasUnsupportedGeometry(boxReport, "copy.disclaimer", "sketch.box"),
    );
  });
  const roughShape = _patchRoughSketch("shape");
  const shapeReport = fixtures.report(preset, defaultInput, roughShape);
  assert.ok(
    _hasUnsupportedGeometry(shapeReport, "copy.added", "sketch.shape") &&
      !_hasUnsupportedGeometry(shapeReport, "copy.map", "sketch.shape") &&
      !_hasUnsupportedGeometry(shapeReport, "zones.0.label", "sketch.shape"),
  );
  assert.equal(fixtures.report(preset, zeroAddedInput, roughShape).ok, true);
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, defaultInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, defaultInput, classicExtreme, 150);
  });
});
