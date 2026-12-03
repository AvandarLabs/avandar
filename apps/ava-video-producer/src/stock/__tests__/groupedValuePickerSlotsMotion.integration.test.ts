import assert from "node:assert/strict";
import test from "node:test";
/** Motion easing, tempo, mid-motion occlusion, and rough checks for Picker. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { PickerZipperDrilldownFixtures as fixtures } from "./PickerZipperDrilldownFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "grouped-value-picker";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, 1.5),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
  field?: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      issue.reason === reason &&
      (field === undefined || issue.field === field)
    );
  });
}

function _hasGeom(
  report: TextFitReport,
  slotId: string,
  field: string,
): boolean {
  return _hasIssue(report, slotId, "unsupported-geometry", field);
}

function _getNumericBase() {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    observations: [
      { id: "a", value: 2 },
      { id: "b", value: 4 },
      { id: "c", value: 4 },
    ],
  };
}

test("grouped value picker rejects travel easing outside unit interval while admitting valid tempo and stagger bounds", () => {
  const input = _getNumericBase();
  const travelOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      travel: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const travelReport = fixtures.report(preset, input, travelOvershoot);
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasGeom(travelReport, "derivedResult.label", "motion.travel.easing") &&
      _hasGeom(
        travelReport,
        "calculation.modeGroups.0.label",
        "motion.travel.easing",
      ) &&
      _hasGeom(travelReport, "calculation.copies.0", "motion.travel.easing"),
    JSON.stringify(travelReport.issues),
  );

  const profileUndershoot = _patchSemantic({
    motion: {
      easingProfile: "snappy",
      easingProfiles: { snappy: [0.3, -1, 0.7, 1] },
    },
  });
  const profileReport = fixtures.report(preset, input, profileUndershoot);
  assert.ok(
    _hasGeom(
      profileReport,
      "derivedResult.label",
      "motion.easingProfiles.snappy",
    ) &&
      _hasGeom(
        profileReport,
        "calculation.copies.0",
        "motion.easingProfiles.snappy",
      ),
    JSON.stringify(profileReport.issues),
  );

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach((motion) => {
    const report = fixtures.report(preset, input, _patchSemantic({ motion }));
    assert.equal(
      report.ok,
      true,
      `${JSON.stringify(motion)}:${JSON.stringify(report.issues)}`,
    );
  });
});

test("grouped value picker rejects mid-motion copy occlusion of mode bay labels under slow ease-in at tempo 0.8", () => {
  const input = _getNumericBase();
  const slowEaseIn = _patchSemantic(
    {
      motion: {
        tempo: 0.8,
        easingProfile: "authored",
        travel: { easing: [0.95, 0, 1, 0.05] },
      },
    },
    "inter",
  );
  const smoothControl = _patchSemantic(
    {
      motion: {
        tempo: 0.8,
        easingProfile: "smooth",
      },
    },
    "inter",
  );
  const controlReport = fixtures.report(preset, input, smoothControl);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  const slowReport = fixtures.report(preset, input, slowEaseIn);
  assert.equal(slowReport.ok, false);
  assert.ok(
    _hasIssue(slowReport, "calculation.modeGroups.1.label", "height-overflow"),
    JSON.stringify(slowReport.issues),
  );
});

test("grouped value picker catches own null copy mid-motion occlusion at frame 71 and press-zero bay occlusion at frame 92", () => {
  const base = stockContracts[preset].defaultInput;
  const ownNullInput = {
    ...base,
    rule: "most-frequent" as const,
    nullPolicy: "include-in-mode" as const,
    showCalculation: true,
    observations: [
      { id: "o0", value: null },
      { id: "o1", value: null },
      { id: "o2", value: 4 },
    ],
    labels: { ...base.labels, missing: "MMMMMMM MMMMMMM MMMMMMMMMM" },
  };
  const travel = { easing: [0, 0.25, 1, 0.25] };
  const ownNullOccluded = fixtures.report(
    preset,
    ownNullInput,
    _patchSemantic(
      { motion: { tempo: 0.8, easingProfile: "authored", travel } },
      "inter",
    ),
  );
  assert.equal(ownNullOccluded.ok, false);
  assert.ok(
    _hasIssue(ownNullOccluded, "observations.0.value", "height-overflow"),
    JSON.stringify(ownNullOccluded.issues),
  );
  const ownNullControl = fixtures.report(
    preset,
    ownNullInput,
    _patchSemantic(
      { motion: { tempo: 1.5, easingProfile: "authored", travel } },
      "inter",
    ),
  );
  assert.equal(ownNullControl.ok, true, JSON.stringify(ownNullControl.issues));

  const pressZeroInput = _getNumericBase();
  const slowTravel = { easing: [0.95, 0, 1, 0.05] };
  const pressZeroReport = fixtures.report(
    preset,
    pressZeroInput,
    _patchSemantic(
      {
        motion: {
          tempo: 0.95,
          press: 0,
          easingProfile: "authored",
          travel: slowTravel,
        },
      },
      "inter",
    ),
  );
  assert.equal(pressZeroReport.ok, false);
  assert.ok(
    _hasIssue(
      pressZeroReport,
      "calculation.modeGroups.1.label",
      "height-overflow",
    ),
    JSON.stringify(pressZeroReport.issues),
  );
  const pressControlReport = fixtures.report(
    preset,
    pressZeroInput,
    _patchSemantic(
      {
        motion: {
          tempo: 0.95,
          press: 4,
          easingProfile: "authored",
          travel: slowTravel,
        },
      },
      "inter",
    ),
  );
  assert.equal(
    pressControlReport.ok,
    true,
    JSON.stringify(pressControlReport.issues),
  );
});

test("grouped value picker attributes rough box and rough shape accurately while preserving Classic admission", () => {
  const input = _getNumericBase();
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasGeom(roughBoxReport, "observations.0.id.0", "sketch.box") &&
      _hasGeom(roughBoxReport, "derivedResult.label", "sketch.box") &&
      _hasGeom(roughBoxReport, "calculation.copies.0", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );

  const firstInput = { ...input, rule: "first" as const };
  const roughShapeReport = fixtures.report(
    preset,
    firstInput,
    _patchSemantic({ sketch: { shape: rough } }, "inter"),
  );
  assert.ok(
    _hasGeom(roughShapeReport, "calculation.formula", "sketch.shape"),
    JSON.stringify(roughShapeReport.issues),
  );
  assert.equal(
    roughShapeReport.issues.some(propEq("slotId", "derivedResult.label")),
    false,
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { chip: 12, card: 24, scale: 3 },
      stroke: { hairline: 12, emphasis: 12, scale: 3 },
      motion: {
        easingProfile: "authored",
        tempo: 0.8,
        staggerScale: 3,
        travel: { easing: [0.3, -1, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 93);
  });
});
