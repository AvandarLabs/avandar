/** Battery Dispatch Balance motion easing, sketch, and text-effect checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { AidAquiferBatteryBenefitFixtures as fixtures } from "./AidAquiferBatteryBenefitFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "battery-dispatch-balance";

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

function _patchSketchProfile(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _patchSecondaryGlow(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          semantic: {
            text: {
              graphic: {
                secondary: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.md",
                  weight: "$atomic.fontWeight.regular",
                  lineHeight: "$lineHeights.selected",
                  color: "$color.textMuted",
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
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("battery dispatch balance guards travel easing and admits tempo scaling", () => {
  const input = stockContracts[preset].defaultInput;
  const overshootSource = _patchTravelOvershoot();
  const overshootReport = fixtures.report(preset, input, overshootSource);
  assert.equal(overshootReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      overshootReport,
      "decision.actorLabel",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        overshootReport,
        "battery.capacityKwh",
        "motion.travel.easing",
      ) &&
      _hasUnsupportedGeometry(
        overshootReport,
        "equation.finalStored.operator",
        "motion.travel.easing",
      ),
    JSON.stringify(overshootReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, overshootSource, 76);
  }, /decision\.actorLabel|battery\.capacityKwh|unsupported-geometry/);

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [24, 76, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("battery dispatch balance attributes rough box accurately while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSketchProfile("box"),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughBoxReport,
      "battery.capacityKwh",
      "sketch.box",
    ) &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "equation.finalStored.operator",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(
        roughBoxReport,
        "windows.chargeLabel",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(roughBoxReport, "copy.disclaimer", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 150);
  });
});

test("battery dispatch balance attributes rough shape on operators and exposed values", () => {
  const input = stockContracts[preset].defaultInput;
  const blankStored = { ...input, copy: { ...input.copy, stored: "" } };
  const report = fixtures.report(
    preset,
    blankStored,
    _patchSketchProfile("shape"),
  );
  assert.equal(report.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(report, "decision.actorLabel", "sketch.shape"),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      report,
      "equation.finalStored.operator",
      "sketch.shape",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      report,
      "equation.finalStored.value",
      "sketch.shape",
    ),
  );
  assert.equal(
    _hasUnsupportedGeometry(report, "copy.disclaimer", "sketch.shape"),
    false,
  );
});

test("battery dispatch balance attributes rough box and travel easing on blank-label equation values", () => {
  const input = stockContracts[preset].defaultInput;
  const blankStored = { ...input, copy: { ...input.copy, stored: "" } };
  const roughBoxBlank = fixtures.report(
    preset,
    blankStored,
    _patchSketchProfile("box"),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughBoxBlank,
      "equation.finalStored.value",
      "sketch.box",
    ),
  );
  const overshootBlank = fixtures.report(
    preset,
    blankStored,
    _patchTravelOvershoot(),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      overshootBlank,
      "equation.finalStored.value",
      "motion.travel.easing",
    ),
  );
});

test("battery dispatch balance rejects secondary text effects in BatteryEquationOperator render", () => {
  const input = stockContracts[preset].defaultInput;
  const glowSource = _patchSecondaryGlow();
  const glowReport = fixtures.report(preset, input, glowSource);
  assert.equal(glowReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      glowReport,
      "equation.initialStored.operator",
      "text.graphic.secondary",
    ),
    JSON.stringify(glowReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, glowSource, 150);
  }, /equation\.initialStored\.operator/);
});
