/** Classroom Access motion easing, tempo, stagger, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { LunchExperimentClassroomMarketFixtures as fixtures } from "./LunchExperimentClassroomMarketFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "classroom-access-rearrangement";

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

function _patchTravelOvershoot(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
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

function _patchRoughSketch(kind: "box" | "shape"): VideoThemeSource {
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

test("classroom access guards travel easing across animated layouts", () => {
  const input = stockContracts[preset].defaultInput;
  const overshootSource = _patchTravelOvershoot();
  const report = fixtures.report(preset, input, overshootSource);
  assert.equal(report.ok, false);
  [
    "learners.0.key",
    "activity.boardText.after",
    "activity.label",
    "caption",
  ].forEach((slotId) => {
    assert.ok(
      _hasUnsupportedGeometry(report, slotId, "motion.travel.easing"),
      `${slotId}:${JSON.stringify(report.issues)}`,
    );
  });
  const minimumReport = fixtures.report(
    preset,
    stockContracts[preset].fixtures[1].input,
    overshootSource,
  );
  assert.ok(
    !_hasUnsupportedGeometry(
      minimumReport,
      "activity.boardText",
      "motion.travel.easing",
    ),
    JSON.stringify(minimumReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, overshootSource, 92);
  });
});

test("classroom access admits tempo scaling across both layouts", () => {
  const variants = [
    stockContracts[preset].defaultInput,
    stockContracts[preset].fixtures[3].input,
  ];
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    variants.forEach((variant) => {
      const timedReport = fixtures.report(preset, variant, source);
      assert.equal(timedReport.ok, true, JSON.stringify(timedReport.issues));
      [24, 72, 92, 150].forEach((frame) => {
        assert.doesNotThrow(() => {
          return fixtures.render(preset, variant, source, frame);
        });
      });
    });
  });
});

test("classroom access attributes rough box and rough shape honestly while admitting Classic extremes", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(preset, input, _patchRoughSketch("box"));
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughBox,
      "activity.boardText.after",
      "sketch.box",
    ) &&
      _hasUnsupportedGeometry(roughBox, "learners.0.key", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "roster.0.index", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "activity.label", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "caption", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );
  const roughShape = fixtures.report(preset, input, _patchRoughSketch("shape"));
  assert.equal(roughShape.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "learners.0.key", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShape,
        "adaptations.0.label",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(roughShape, "activity.label", "sketch.shape") &&
      !_hasUnsupportedGeometry(
        roughShape,
        "activity.boardText.after",
        "sketch.shape",
      ),
    JSON.stringify(roughShape.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 92);
  });
});
