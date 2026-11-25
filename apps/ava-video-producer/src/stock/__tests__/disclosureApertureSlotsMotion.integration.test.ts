/** Disclosure Aperture motion easing, tempo, stagger, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { CustodyDashboardApertureDetourFixtures as fixtures } from "./CustodyDashboardApertureDetourFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/DisclosureAperture/DisclosureAperture.schema";

const preset = "disclosure-aperture";

function _createAllRetainInput(): Input {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    fields: base.fields.map((field) => {
      return { ...field, disclosure: "retain" as const };
    }),
  };
}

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

function _patchTempoStagger(
  tempo: number,
  staggerScale: number,
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: {
            tempo: { selected: tempo },
            multiplier: { selectedStagger: staggerScale },
          },
          semantic: {
            motion: {
              tempo: "$atomic.tempo.selected",
              staggerScale: "$atomic.multiplier.selectedStagger",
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

test("disclosure aperture guards travel easing even when all fields are retained", () => {
  const retainInput = _createAllRetainInput();
  const overshootSource = _patchTravelOvershoot();
  const report = fixtures.report(preset, retainInput, overshootSource);
  assert.equal(report.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(report, "copy.boundary", "motion.travel.easing") &&
      _hasUnsupportedGeometry(report, "fields.0.label", "motion.travel.easing"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, retainInput, overshootSource, 48);
  });

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach(({ tempo, staggerScale }) => {
    const source = _patchTempoStagger(tempo, staggerScale);
    const passReport = fixtures.report(preset, retainInput, source);
    assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
    [18, 48, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, retainInput, source, frame);
      });
    });
  });
});

test("disclosure aperture attributes rough box and rough shape on generic slots while keeping Classic admission", () => {
  const retainInput = _createAllRetainInput();
  const roughBox = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { box: "$sketch.profile.rough" } } },
      },
    },
  });
  const roughBoxReport = fixtures.report(preset, retainInput, roughBox);
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "copy.boundary", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "fields.0.label", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );

  const roughShape = fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
  const roughShapeReport = fixtures.report(preset, retainInput, roughShape);
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "copy.boundary",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "fields.0.label",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );

  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, retainInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, retainInput, classicExtreme, 48);
  });
});
