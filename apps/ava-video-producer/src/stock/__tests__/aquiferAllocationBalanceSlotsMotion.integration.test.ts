/** Aquifer Allocation Balance easing, tempo, rough-box, and shape checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { AidAquiferBatteryBenefitFixtures as fixtures } from "./AidAquiferBatteryBenefitFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "aquifer-allocation-balance";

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

test("aquifer allocation balance guards travel easing and admits tempo scaling", () => {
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
        "cutaway.requested",
        "motion.travel.easing",
      ),
    JSON.stringify(overshootReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, overshootSource, 60);
  }, /decision\.actorLabel|cutaway\.requested|unsupported-geometry/);

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [24, 60, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("aquifer allocation balance attributes rough box accurately while admitting Classic", () => {
  const input = stockContracts[preset].defaultInput;
  const hiddenInitial = {
    ...input,
    showUnallocatedRequest: false,
    copy: { ...input.copy, initial: "" },
  };
  const roughBoxSource = _patchSketchProfile("box");
  const roughBoxReport = fixtures.report(preset, input, roughBoxSource);
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "cutaway.requested", "sketch.box"),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughBoxReport,
      "flowKeys.unallocated",
      "sketch.box",
    ),
  );
  assert.equal(
    _hasUnsupportedGeometry(roughBoxReport, "boundary.label", "sketch.box"),
    false,
  );
  assert.equal(
    _hasUnsupportedGeometry(roughBoxReport, "copy.disclaimer", "sketch.box"),
    false,
  );
  const hiddenBox = fixtures.report(preset, hiddenInitial, roughBoxSource);
  assert.ok(
    _hasUnsupportedGeometry(hiddenBox, "budget.initial.value", "sketch.box"),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 150);
  });
});

test("aquifer allocation balance attributes rough shape only on badge- and cutaway-adjacent slots", () => {
  const input = stockContracts[preset].defaultInput;
  const roughShapeSource = _patchSketchProfile("shape");
  const roughShapeReport = fixtures.report(preset, input, roughShapeSource);
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "flowKeys.recharge",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(roughShapeReport, "copy.unit", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "copy.disclaimer",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "boundary.label",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );

  const hiddenShapeReport = fixtures.report(
    preset,
    { ...input, showUnallocatedRequest: false },
    roughShapeSource,
  );
  assert.ok(
    !_hasUnsupportedGeometry(
      hiddenShapeReport,
      "copy.disclaimer",
      "sketch.shape",
    ),
    JSON.stringify(hiddenShapeReport.issues),
  );
});
