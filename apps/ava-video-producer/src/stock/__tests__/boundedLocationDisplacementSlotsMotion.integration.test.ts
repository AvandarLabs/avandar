/** Bounded Location Displacement motion easing, tempo, and rough checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { BoundaryBoundedCarbonCatchmentFixtures as fixtures } from "./BoundaryBoundedCarbonCatchmentFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "bounded-location-displacement";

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

function _patchOvershoot(kind: "reveal" | "travel"): VideoThemeSource {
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

function _patchSketchProfile(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
      },
    },
  });
}

function _patchDataGlow(font = "figtreeStudio"): VideoThemeSource {
  return fixtures.patchTheme({
    font,
    patch: {
      other: {
        video: {
          semantic: {
            text: {
              graphic: {
                data: {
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
              travel: { easing: "$atomic.easing.overshoot" },
            },
          },
        },
      },
    },
  });
}

test("bounded location guards travel and reveal easing on matching marker slots", () => {
  const input = stockContracts[preset].defaultInput;
  const travelReport = fixtures.report(
    preset,
    input,
    _patchOvershoot("travel"),
  );
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "locations.0.localIndex",
      "motion.travel.easing",
    ) &&
      !_hasUnsupportedGeometry(
        travelReport,
        "locations.0.publicIndex",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );
  const revealReport = fixtures.report(
    preset,
    input,
    _patchOvershoot("reveal"),
  );
  assert.equal(revealReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "locations.0.publicIndex",
      "motion.reveal.easing",
    ) &&
      !_hasUnsupportedGeometry(
        revealReport,
        "locations.0.localIndex",
        "motion.reveal.easing",
      ),
    JSON.stringify(revealReport.issues),
  );
});

test("bounded location admits slow and fast tempos across all marker frames", () => {
  const input = stockContracts[preset].defaultInput;
  [0.8, 1.5].forEach((tempo) => {
    const tempoSource = _patchTempo(tempo);
    const tempoReport = fixtures.report(preset, input, tempoSource);
    assert.equal(tempoReport.ok, true, JSON.stringify(tempoReport.issues));
    [30, 70, 90, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, input, tempoSource, frame);
      });
    });
  });
});

test("bounded location rejects data text effects on all marker and approximate index slots", () => {
  const input = stockContracts[preset].defaultInput;
  const glowSource = _patchDataGlow();
  const report = fixtures.report(preset, input, glowSource);
  assert.equal(report.ok, false);
  [
    "locations.0.localIndex",
    "locations.1.localIndex",
    "locations.0.publicIndex",
    "locations.1.publicIndex",
    "locations.0.approximateIndex",
    "locations.1.approximateIndex",
  ].forEach((slotId) => {
    assert.ok(
      _hasUnsupportedGeometry(report, slotId, "text.graphic.data"),
      `${slotId}: ${JSON.stringify(report.issues)}`,
    );
  });
  assert.throws(() => {
    return fixtures.render(preset, input, glowSource, 150);
  });
  const classicGlow = _patchDataGlow("arial");
  assert.equal(fixtures.report(preset, input, classicGlow).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicGlow, 150);
  });
});

test("bounded location attributes rough box and rough shape honestly", () => {
  const input = stockContracts[preset].defaultInput;
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSketchProfile("box"),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "copy.before", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "locations.0.publicIndex",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(roughBoxReport, "copy.context", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );
  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSketchProfile("shape"),
  );
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "locations.0.localIndex",
      "sketch.shape",
    ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "locations.0.publicIndex",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(roughShapeReport, "copy.before", "sketch.shape"),
    JSON.stringify(roughShapeReport.issues),
  );
});

test("bounded location admits Classic under extreme rough and easing tokens", () => {
  const input = stockContracts[preset].defaultInput;
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 150);
  });
});
