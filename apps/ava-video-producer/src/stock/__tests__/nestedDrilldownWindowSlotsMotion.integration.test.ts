/** Motion easing, tempo, stagger, and rough-sketch checks for Drilldown. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { PickerZipperDrilldownFixtures as fixtures } from "./PickerZipperDrilldownFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "nested-drilldown-window";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, 1.5),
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

test("nested drilldown window rejects reveal easing outside unit interval while admitting valid tempo and stagger bounds", () => {
  const input = stockContracts[preset].defaultInput;
  const revealOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      reveal: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const revealReport = fixtures.report(preset, input, revealOvershoot);
  assert.equal(revealReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "contextHeading",
      "motion.reveal.easing",
    ) &&
      _hasUnsupportedGeometry(
        revealReport,
        "labels.detail",
        "motion.reveal.easing",
      ) &&
      _hasUnsupportedGeometry(
        revealReport,
        "parentGroups.0.label",
        "motion.reveal.easing",
      ) &&
      _hasUnsupportedGeometry(
        revealReport,
        "records.0.label",
        "motion.reveal.easing",
      ),
    JSON.stringify(revealReport.issues),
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
      "subgroups.0.label",
      "motion.easingProfiles.snappy",
    ) &&
      _hasUnsupportedGeometry(
        profileReport,
        "records.0.label",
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

test("nested drilldown window attributes rough box and rough shape accurately while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughBoxReport,
      "parentGroups.0.label",
      "sketch.box",
    ) &&
      _hasUnsupportedGeometry(roughBoxReport, "labels.detail", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "subgroups.0.label",
        "sketch.box",
      ) &&
      _hasUnsupportedGeometry(roughBoxReport, "records.0.label", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );
  assert.equal(
    roughBoxReport.issues.some((issue) => {
      return (
        issue.slotId === "labels.root" || issue.slotId === "selectionPath.0"
      );
    }),
    false,
  );

  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { shape: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "labels.root", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "selectionPath.0",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
  assert.equal(
    roughShapeReport.issues.some((issue) => {
      return (
        issue.slotId === "parentGroups.0.label" ||
        issue.slotId === "records.0.label"
      );
    }),
    false,
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { chip: 12, card: 24, scale: 3 },
      stroke: { default: 12, scale: 3 },
      motion: {
        easingProfile: "authored",
        tempo: 0.8,
        staggerScale: 3,
        reveal: { easing: [0.3, -1, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 74);
  });
});
