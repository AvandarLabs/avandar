/** Street Shade Installation motion easing, tempo, and rough-profile checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SpecimenStormwaterStratifiedShadeFixtures as fixtures } from "./SpecimenStormwaterStratifiedShadeFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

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

test("street shade installation guards travel and reveal easing while admitting slow and fast tempos", () => {
  const input = stockContracts[preset].defaultInput;
  (["travel", "reveal"] as const).forEach((kind) => {
    const source = _patchOvershoot(kind);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(report, "copy.added", `motion.${kind}.easing`) &&
        _hasUnsupportedGeometry(report, "areaBalance", `motion.${kind}.easing`),
      `${kind}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, input, source, 150);
    });
  });

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 36, 66, 96, 108, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("street shade installation attributes rough-box always and rough-shape only when added shade mounts structures", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const zeroAddedInput = stockContracts[preset].fixtures[5].input;
  const roughBox = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
      },
    },
  });
  [defaultInput, zeroAddedInput].forEach((input) => {
    const boxReport = fixtures.report(preset, input, roughBox);
    assert.equal(boxReport.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(boxReport, "zones.0.label", "sketch.box"),
      JSON.stringify(boxReport.issues),
    );
    assert.throws(() => {
      return fixtures.render(preset, input, roughBox, 150);
    });
  });

  const roughShape = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
  const shapeDefaultReport = fixtures.report(preset, defaultInput, roughShape);
  assert.equal(shapeDefaultReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(shapeDefaultReport, "copy.added", "sketch.shape"),
    JSON.stringify(shapeDefaultReport.issues),
  );
  assert.equal(fixtures.report(preset, zeroAddedInput, roughShape).ok, true);

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, defaultInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, defaultInput, classicExtreme, 150);
  });
});
