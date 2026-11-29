import assert from "node:assert/strict";
import test from "node:test";
/** Serviceable Panel Swap easing, tempo, whip travel, and rough checks. */
import { propEq } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { PanelJigTableWeaveFixtures as fixtures } from "./PanelJigTableWeaveFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "serviceable-panel-swap";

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

function _patchTempoAndWhip(
  tempo: number,
  whipFrames?: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { selected: tempo },
            ...(whipFrames !== undefined
              ? { duration: { selectedWhip: whipFrames } }
              : {}),
          },
          semantic: {
            motion: {
              tempo: "$atomic.tempo.selected",
              ...(whipFrames !== undefined
                ? { whip: "$atomic.duration.selectedWhip" }
                : {}),
            },
          },
        },
      },
    },
  });
}

function _patchOvershootTravel(): VideoThemeSource {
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
            corner: { scale: "$atomic.multiplier.triple" },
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

test("serviceable panel swap rejects uncertified travel easing while admitting valid tempo bounds", () => {
  const input = stockContracts[preset].defaultInput;
  const travelOvershoot = _patchOvershootTravel();
  const travelReport = fixtures.report(preset, input, travelOvershoot);
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "modules.1.label",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "labels.removed",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, travelOvershoot, 90);
  });

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempoAndWhip(tempo);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 84, 100, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

test("serviceable panel swap rejects slow whip travel that overlaps removed caption at frame 117", () => {
  const input = stockContracts[preset].defaultInput;
  const normalSource = _patchTempoAndWhip(1, 14);
  assert.equal(fixtures.report(preset, input, normalSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, normalSource, 117);
  });

  const slowWhipSource = _patchTempoAndWhip(0.8, 36);
  const slowReport = fixtures.report(preset, input, slowWhipSource);
  assert.equal(slowReport.ok, false);
  assert.ok(
    slowReport.issues.some(propEq("slotId", "labels.removed")),
    JSON.stringify(slowReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, slowWhipSource, 117);
  }, /labels\.removed/);
});

test("serviceable panel swap attributes rough box and rough shape while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBox = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
      },
    },
  });
  const roughBoxReport = fixtures.report(preset, input, roughBox);
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "modules.0.label", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "labels.whole", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );

  const roughShape = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
  const roughShapeReport = fixtures.report(preset, input, roughShape);
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "modules.1.label",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(roughShapeReport, "workerLabel", "sketch.shape"),
    JSON.stringify(roughShapeReport.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 100);
  });
});
