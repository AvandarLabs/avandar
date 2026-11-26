/** Voluntary Family Reunion motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "voluntary-family-reunion";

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

function _patchRoughSketch(kind: "box" | "shape"): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: { semantic: { sketch: { [kind]: "$sketch.profile.rough" } } },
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

test("voluntary reunion guards travel easing on acceptance and moving member labels while admitting tempo", () => {
  const shownMembers = stockContracts[preset].fixtures[3].input;
  const travelReport = fixtures.report(
    preset,
    shownMembers,
    _patchTravelOvershoot(),
  );
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "invitations.0.acceptance",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "groups.0.members.0.label",
        "motion.travel.easing",
      ) &&
      !_hasUnsupportedGeometry(
        travelReport,
        "meetingLabel",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, shownMembers, source).ok, true);
    assert.doesNotThrow(() => {
      return fixtures.render(preset, shownMembers, source, 84);
    });
  });
});

test("voluntary reunion attributes rough box and rough shape accurately while admitting Classic", () => {
  const shownMembers = stockContracts[preset].fixtures[3].input;
  const roughBoxReport = fixtures.report(
    preset,
    shownMembers,
    _patchRoughSketch("box"),
  );
  assert.equal(roughBoxReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughBoxReport,
      "invitations.0.heading",
      "sketch.box",
    ) &&
      _hasUnsupportedGeometry(roughBoxReport, "groups.0.label", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBoxReport, "meetingLabel", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );
  const roughShapeReport = fixtures.report(
    preset,
    shownMembers,
    _patchRoughSketch("shape"),
  );
  assert.equal(roughShapeReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "invitations.0.acceptance",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "groups.0.members.0.label",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "meetingLabel",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, shownMembers, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, shownMembers, classicExtreme, 84);
  });
});
