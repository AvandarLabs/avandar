/** Shared Jig Preparation motion easing, tempo, and rough-profile checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PanelJigTableWeaveFixtures as fixtures } from "./PanelJigTableWeaveFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/SharedJigPreparation/SharedJigPreparation.schema";

const preset = "shared-jig-preparation";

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

function _patchRoughActionTheme(roughShape: boolean): VideoThemeSource {
  return fixtures.patchTheme({
    font: "inter",
    lineHeight: 10.2,
    patch: {
      lineHeights: { selected: "10.2" },
      other: {
        video: {
          atomic: { letterSpacing: { selected: 0.25 } },
          semantic: {
            ...(roughShape
              ? { sketch: { shape: "$sketch.profile.rough" } }
              : {}),
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.regular",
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

test("shared jig preparation rejects uncertified travel easing while admitting valid tempo bounds", () => {
  const input = stockContracts[preset].defaultInput;
  const travelOvershoot = _patchOvershootTravel();
  const travelReport = fixtures.report(preset, input, travelOvershoot);
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "guide.label",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "makerLabel",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, travelOvershoot, 90);
  });

  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, true, JSON.stringify(report.issues));
    [0, 35, 70, 125, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, source, frame);
      });
    });
  });
});

function _patchRoughSketch(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

const EXPECTED_ROUGH_BOX_SLOTS = [
  "collaborators.0.workpieceLabel",
  "labels.prepare",
  "labels.apply",
  "labels.retained",
] as const;

const EXPECTED_ROUGH_SHAPE_SLOTS = [
  "guide.label",
  "makerLabel",
  "labels.prepare",
  "labels.apply",
  "labels.retained",
] as const;

test("shared jig preparation attributes rough box and rough shape while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchRoughSketch("box"),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    EXPECTED_ROUGH_BOX_SLOTS.every((slotId) => {
      return _hasUnsupportedGeometry(roughBoxReport, slotId, "sketch.box");
    }) &&
      !_hasUnsupportedGeometry(roughBoxReport, "labels.example", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );

  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchRoughSketch("shape"),
  );
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    EXPECTED_ROUGH_SHAPE_SLOTS.every((slotId) => {
      return _hasUnsupportedGeometry(roughShapeReport, slotId, "sketch.shape");
    }) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "labels.example",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 90);
  });
});

test("shared jig preparation attributes rough shape on 2-line action caption bounded by jig tool while keeping smooth control passing", () => {
  const minimum = stockContracts[preset].fixtures[1].input;
  const actionInput: Input = {
    ...minimum,
    guide: { ...minimum.guide, label: " " },
    collaborators: [{ ...minimum.collaborators[0], label: " " }],
    labels: {
      ...minimum.labels,
      prepare: "WWWWWWWWWWWWWWWWWW WWWWWWWWWWWWWWW",
    },
  };
  const smoothSource = _patchRoughActionTheme(false);
  const smoothReport = fixtures.report(preset, actionInput, smoothSource);
  assert.equal(smoothReport.ok, true, JSON.stringify(smoothReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, actionInput, smoothSource, 24);
  });

  const roughSource = _patchRoughActionTheme(true);
  const roughReport = fixtures.report(preset, actionInput, roughSource);
  assert.equal(roughReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughReport, "labels.prepare", "sketch.shape") &&
      !_hasUnsupportedGeometry(roughReport, "labels.example", "sketch.shape"),
    JSON.stringify(roughReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, actionInput, roughSource, 24);
  }, /labels\.prepare/);
});
