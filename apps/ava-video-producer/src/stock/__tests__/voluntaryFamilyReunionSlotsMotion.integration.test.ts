/** Voluntary Family Reunion motion easing, tempo, and sketch checks. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { SurveillanceTravelVaccinationReunionFixtures as fixtures } from "./SurveillanceTravelVaccinationReunionFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/VoluntaryFamilyReunion/VoluntaryFamilyReunion.schema";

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

function _patchTravelOvershoot(
  curve: readonly [number, number, number, number],
): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [...curve] } },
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

test("voluntary reunion guards positive and negative travel overshoot on acceptance and member labels", () => {
  const shownMembers = stockContracts[preset].fixtures[3].input;
  const extendedAcceptance: Input = {
    ...shownMembers,
    invitationLabels: {
      ...shownMembers.invitationLabels,
      acceptance: "We agree to meet today ok",
    },
  };
  const curves: ReadonlyArray<readonly [number, number, number, number]> = [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ];
  curves.forEach((curve) => {
    const travelReport = fixtures.report(
      preset,
      extendedAcceptance,
      _patchTravelOvershoot(curve),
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
    );
  });
});

function _createBlankReunionInput(shownMembers: Readonly<Input>): Input {
  return {
    ...shownMembers,
    groups: shownMembers.groups.map((group, groupIndex) => {
      return groupIndex === 0
        ? {
            ...group,
            label: " ",
            members: group.members.map((member, memberIndex) => {
              return memberIndex === 0 ? { ...member, label: "" } : member;
            }),
          }
        : group;
    }),
    invitationLabels: { heading: " ", acceptance: "" },
  };
}

function _patchCombinedRoughAndOvershoot(): VideoThemeSource {
  return fixtures.patchTheme({
    patch: {
      other: {
        video: {
          atomic: { easing: { overshoot: [0.3, 2, 0.6, 2] } },
          semantic: {
            sketch: {
              box: "$sketch.profile.rough",
              shape: "$sketch.profile.rough",
            },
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

test("voluntary reunion admits tempos and spares blank labels under rough sketch and overshoot", () => {
  const shownMembers = stockContracts[preset].fixtures[3].input;
  [0.8, 1.5].forEach((tempo) => {
    const source = _patchTempo(tempo);
    assert.equal(fixtures.report(preset, shownMembers, source).ok, true);
    assert.doesNotThrow(() => {
      return fixtures.render(preset, shownMembers, source, 84);
    });
  });
  const blankIds = new Set([
    "groups.0.label",
    "invitations.0.heading",
    "invitations.0.acceptance",
    "groups.0.members.0.label",
  ]);
  const blankInput = _createBlankReunionInput(shownMembers);
  const combined = _patchCombinedRoughAndOvershoot();
  assert.deepEqual(
    fixtures.report(preset, blankInput, combined).issues.filter((issue) => {
      return blankIds.has(issue.slotId);
    }),
    [],
  );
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
      "groups.0.members.0.label",
      "sketch.shape",
    ) &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "meetingLabel",
        "sketch.shape",
      ),
  );
  const classicExtreme = _createClassicExtremeTheme();
  assert.equal(fixtures.report(preset, shownMembers, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, shownMembers, classicExtreme, 84);
  });
});

test("voluntary reunion attributes rough sketch shape on invitation headings touching checkmark", () => {
  const base = stockContracts[preset].defaultInput;
  const blankAcceptanceInput: Input = {
    ...base,
    invitationLabels: {
      heading: "WWWWWWW WWWWWW WWWWWWWWWWW",
      acceptance: "",
    },
  };
  const roughShapeSource = fixtures.patchTheme({
    font: "inter",
    lineHeight: 2.6,
    weight: 700,
    letterSpacing: 0.4,
    patch: {
      other: {
        video: { semantic: { sketch: { shape: "$sketch.profile.rough" } } },
      },
    },
  });
  const report = fixtures.report(
    preset,
    blankAcceptanceInput,
    roughShapeSource,
  );
  assert.equal(report.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(report, "invitations.0.heading", "sketch.shape") &&
      _hasUnsupportedGeometry(report, "invitations.1.heading", "sketch.shape"),
  );
});
