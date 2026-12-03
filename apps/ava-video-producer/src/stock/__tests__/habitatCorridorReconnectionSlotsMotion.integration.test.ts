/** Habitat Corridor Reconnection motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { GrievanceHabitatDialogueLocationFixtures as fixtures } from "./GrievanceHabitatDialogueLocationFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/HabitatCorridorReconnection/HabitatCorridorReconnection.schema";

const preset = "habitat-corridor-reconnection";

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

function _patchTravelCurve(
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
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

function _patchRoughShape(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _patchWideRoughBox(): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { letterSpacing: { selected: 0.35 } },
          semantic: {
            sketch: { box: "$sketch.profile.rough" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
                  color: "$color.text",
                },
              },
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
            },
          },
        },
      },
    },
  });
}

test("habitat corridor reconnection guards positive and negative travel overshoot differentially", () => {
  const input = stockContracts[preset].fixtures[3].input;
  const curves: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ];
  curves.forEach((curve) => {
    const source = _patchTravelCurve(curve);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "copy.crossing",
        "motion.travel.easing",
      ) &&
        _hasUnsupportedGeometry(
          report,
          "copy.barrier",
          "motion.travel.easing",
        ) &&
        !_hasUnsupportedGeometry(report, "copy.map", "motion.travel.easing") &&
        !_hasUnsupportedGeometry(
          report,
          "copy.disclaimer",
          "motion.travel.easing",
        ),
      JSON.stringify(report.issues),
    );
    assert.throws(() => {
      return fixtures.render(preset, input, source, 68);
    });
  });
});

test("habitat corridor reconnection certifies slow and fast tempo scaling", () => {
  const input = stockContracts[preset].fixtures[3].input;
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [32, 68, 95, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("habitat corridor reconnection attributes rough box and shape differentially while admitting Classic", () => {
  const base = stockContracts[preset].defaultInput;
  const twoLineAction: Input = {
    ...base,
    decision: { ...base.decision, actionLabel: "W".repeat(34) },
  };
  const box = fixtures.report(preset, twoLineAction, _patchWideRoughBox());
  assert.equal(box.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(box, "decision.actionLabel", "sketch.box") &&
      !_hasUnsupportedGeometry(box, "copy.crossing", "sketch.box") &&
      !_hasUnsupportedGeometry(box, "copy.disclaimer", "sketch.box"),
    JSON.stringify(box.issues),
  );
  const shape = fixtures.report(preset, base, _patchRoughShape());
  assert.equal(shape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(shape, "copy.crossing", "sketch.shape") &&
      _hasUnsupportedGeometry(shape, "patches.0.label", "sketch.shape") &&
      !_hasUnsupportedGeometry(shape, "copy.disclaimer", "sketch.shape"),
    JSON.stringify(shape.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, base, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, base, classicExtreme, 68);
  });
});
