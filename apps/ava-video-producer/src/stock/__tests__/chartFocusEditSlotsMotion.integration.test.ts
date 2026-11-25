/** Chart Focus Edit travel easing, direct-label pose, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { NormalizationFocusLeaseSpliceFixtures as fixtures } from "./NormalizationFocusLeaseSpliceFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "chart-focus-edit";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: fixtures.theme(font, 1.5),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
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

test("chart focus edit rejects uncertified travel easing for moving labels while admitting focus-only mode", () => {
  const input = stockContracts[preset].defaultInput;
  const travelOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      travel: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const travelReport = fixtures.report(preset, input, travelOvershoot);
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "categories.0.label",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "categories.1.label",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );

  const focusOnlyReport = fixtures.report(
    preset,
    { ...input, treatment: "focus" },
    travelOvershoot,
  );
  assert.equal(
    focusOnlyReport.ok,
    true,
    "focus-only keeps labels static at x=20 and has no travel dependency",
  );

  const profileUndershoot = _patchSemantic({
    motion: {
      easingProfile: "snappy",
      easingProfiles: { snappy: [0.3, -1, 0.7, 1] },
    },
  });
  const profileReport = fixtures.report(preset, input, profileUndershoot);
  assert.ok(
    _hasUnsupportedGeometry(
      profileReport,
      "categories.0.label",
      "motion.easingProfiles.snappy",
    ),
    JSON.stringify(profileReport.issues),
  );

  [{ tempo: 0.8 }, { tempo: 1.5 }].forEach((motion) => {
    const report = fixtures.report(preset, input, _patchSemantic({ motion }));
    assert.equal(
      report.ok,
      true,
      `${JSON.stringify(motion)}:${JSON.stringify(report.issues)}`,
    );
  });
});

test("chart focus edit catches settled direct-label collision against thick left axis while focus-only passes", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    categories: [
      { id: "paper", label: "MMMMMMMMMMMMM", value: 4 },
      { id: "ink", label: "Ink", value: 7 },
    ],
  };
  const thickAxis = _patchSemantic(
    {
      stroke: { hairline: 9, scale: 3 },
      text: {
        graphic: {
          value: { size: 10 },
          data: { weight: 700, letterSpacing: 0.03 },
        },
      },
    },
    "inter",
  );
  const focusControl = fixtures.report(
    preset,
    { ...input, treatment: "focus" },
    thickAxis,
  );
  assert.equal(
    focusControl.ok,
    true,
    `focus-only stays at x=20:${JSON.stringify(focusControl.issues)}`,
  );

  const directReport = fixtures.report(
    preset,
    { ...input, treatment: "both" },
    thickAxis,
  );
  assert.equal(directReport.ok, false);
  assert.ok(
    directReport.issues.some((issue) => {
      return (
        issue.slotId === "categories.0.label" &&
        issue.reason === "word-overflow"
      );
    }),
    JSON.stringify(directReport.issues),
  );
});

test("chart focus edit attributes rough shape accurately while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { shape: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "scale.min", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "categories.0.label",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "categories.0.value",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { scale: 3 },
      stroke: { scale: 3 },
      motion: {
        easingProfile: "authored",
        tempo: 0.8,
        travel: { easing: [0.3, -1, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 76);
  });
});
