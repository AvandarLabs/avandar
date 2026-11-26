/** Classroom Day Presence easing, tempo, sketch, and text-effect checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { ChosenClassroomClusterColdChainFixtures as fixtures } from "./ChosenClassroomClusterColdChainFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "classroom-day-presence";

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

function _patchRevealOvershoot(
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
              reveal: { easing: "$atomic.easing.overshoot" },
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

function _patchRoleGlow(role: "body" | "data" | "secondary"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          semantic: {
            text: {
              graphic: {
                [role]: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  color: "$color.text",
                  glow: "$effect.halo",
                },
              },
            },
          },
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
            },
          },
        },
      },
    },
  });
}

test("classroom day presence guards positive and negative reveal overshoot while admitting tempo scaling", () => {
  const input = stockContracts[preset].defaultInput;
  (
    [
      [0.3, 2, 0.6, 2],
      [0.3, -1, 0.6, -1],
    ] as const
  ).forEach((bezier) => {
    const report = fixtures.report(
      preset,
      input,
      _patchRevealOvershoot(bezier),
    );
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(
        report,
        "learners.3.unknown",
        "motion.reveal.easing",
      ) &&
        !_hasUnsupportedGeometry(
          report,
          "days.0.label",
          "motion.reveal.easing",
        ) &&
        !_hasUnsupportedGeometry(
          report,
          "totals.roster",
          "motion.reveal.easing",
        ),
      JSON.stringify(report.issues),
    );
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

test("classroom day presence attributes rough box and rough shape differentially and admits Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(preset, input, _patchSketchProfile("box"));
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "learners.0.label", "sketch.box") &&
      _hasUnsupportedGeometry(roughBox, "labels.absent", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "days.0.label", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBox, "totals.absent", "sketch.box"),
    JSON.stringify(roughBox.issues),
  );

  const roughShape = fixtures.report(
    preset,
    input,
    _patchSketchProfile("shape"),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "days.0.label", "sketch.shape") &&
      _hasUnsupportedGeometry(roughShape, "learners.0.label", "sketch.shape") &&
      _hasUnsupportedGeometry(roughShape, "labels.unknown", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughShape, "totals.unknown", "sketch.shape"),
    JSON.stringify(roughShape.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 110);
  });
});

test("classroom day presence attributes active text-effect glow on body, data, and secondary roles", () => {
  const input = stockContracts[preset].defaultInput;
  (
    [
      ["body", "learners.3.unknown"],
      ["data", "learners.0.impressions.0"],
      ["secondary", "days.0.number"],
    ] as const
  ).forEach(([role, slotId]) => {
    const source = _patchRoleGlow(role);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, false);
    assert.ok(
      _hasUnsupportedGeometry(report, slotId, `text.graphic.${role}`),
      `${role}:${JSON.stringify(report.issues)}`,
    );
    assert.throws(() => {
      return fixtures.render(preset, input, source, 24);
    });
  });
});
