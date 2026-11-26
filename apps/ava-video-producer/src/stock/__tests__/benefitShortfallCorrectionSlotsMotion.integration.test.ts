/** Benefit Shortfall Correction easing, stagger, and sketch profile checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { AidAquiferBatteryBenefitFixtures as fixtures } from "./AidAquiferBatteryBenefitFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "benefit-shortfall-correction";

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

function _patchTempoAndStagger(
  tempo: number,
  staggerScale: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { selected: tempo },
            multiplier: { stagger: staggerScale },
          },
          semantic: {
            motion: {
              tempo: "$atomic.tempo.selected",
              staggerScale: "$atomic.multiplier.stagger",
            },
          },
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

test("benefit shortfall correction guards travel easing and admits tempo and stagger scaling", () => {
  const input = stockContracts[preset].defaultInput;
  const overshootSource = _patchTravelOvershoot();
  const overshootReport = fixtures.report(preset, input, overshootSource);
  assert.equal(overshootReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      overshootReport,
      "unitLabel",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        overshootReport,
        "payments.0.label",
        "motion.travel.easing",
      ),
    JSON.stringify(overshootReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, overshootSource, 80);
  });

  [
    [0.8, 1.5],
    [1.5, 0.5],
  ].forEach(([tempo, stagger]) => {
    const source = _patchTempoAndStagger(tempo, stagger);
    const dense = stockContracts[preset].fixtures[2].input;
    const report = fixtures.report(preset, dense, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [20, 80, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, dense, source, frame);
      });
    });
  });
});

test("benefit shortfall correction attributes rough box and rough shape accurately while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.report(preset, input, _patchSketchProfile("box"));
  assert.equal(roughBox.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "payments.0.label", "sketch.box"),
  );
  assert.ok(_hasUnsupportedGeometry(roughBox, "labels.stated", "sketch.box"));
  assert.ok(
    _hasUnsupportedGeometry(roughBox, "people.participant", "sketch.box"),
  );
  assert.ok(_hasUnsupportedGeometry(roughBox, "people.worker", "sketch.box"));
  assert.equal(
    _hasUnsupportedGeometry(roughBox, "exampleLabel", "sketch.box"),
    false,
  );
  assert.equal(
    _hasUnsupportedGeometry(roughBox, "unitLabel", "sketch.box"),
    false,
  );

  const roughShape = fixtures.report(
    preset,
    input,
    _patchSketchProfile("shape"),
  );
  assert.equal(roughShape.ok, false);
  assert.ok(_hasUnsupportedGeometry(roughShape, "unitLabel", "sketch.shape"));
  assert.ok(
    _hasUnsupportedGeometry(roughShape, "payments.0.label", "sketch.shape"),
  );
  assert.equal(
    _hasUnsupportedGeometry(roughShape, "exampleLabel", "sketch.shape"),
    false,
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 80);
  });
});

test("benefit shortfall correction attributes exposed unitLabel rough box and showTotals-false travel easing", () => {
  const input = stockContracts[preset].defaultInput;
  const exposedInput = {
    ...input,
    showTotals: false,
    labels: { ...input.labels, stated: "" },
    payments: input.payments.map((payment) => {
      return { ...payment, label: "", correctionUnits: 0 };
    }),
  };
  const exposedBoxReport = fixtures.report(
    preset,
    exposedInput,
    _patchSketchProfile("box"),
  );
  assert.ok(
    _hasUnsupportedGeometry(exposedBoxReport, "unitLabel", "sketch.box"),
    JSON.stringify(exposedBoxReport.issues),
  );

  const hiddenTotalsMotion = fixtures.report(
    preset,
    exposedInput,
    _patchTravelOvershoot(),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      hiddenTotalsMotion,
      "labels.received",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        hiddenTotalsMotion,
        "labels.correction",
        "motion.travel.easing",
      ) &&
      _hasUnsupportedGeometry(
        hiddenTotalsMotion,
        "labels.unresolved",
        "motion.travel.easing",
      ),
    JSON.stringify(hiddenTotalsMotion.issues),
  );
});
