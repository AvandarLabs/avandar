/** Motion easing, tempo, mid-motion tray occlusion, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { PickerZipperDrilldownFixtures as fixtures } from "./PickerZipperDrilldownFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "keyed-row-zipper";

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

test("keyed row zipper rejects travel easing outside unit interval while admitting valid tempo and stagger bounds", () => {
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
      "labels.unmatched",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "leftRows.0.key",
        "motion.travel.easing",
      ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "rightRows.2.value",
        "motion.travel.easing",
      ),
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
    _hasUnsupportedGeometry(
      profileReport,
      "labels.title",
      "motion.easingProfiles.snappy",
    ) &&
      _hasUnsupportedGeometry(
        profileReport,
        "rightRows.2.key",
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

test("keyed row zipper catches mid-motion context-row occlusion of labels.unmatched and admits it once travel settles before frame 91", () => {
  const changed = stockContracts[preset].fixtures[3].input;
  const tempoOne = _patchSemantic({ motion: { tempo: 1.0 } }, "inter");
  const tempoFast = _patchSemantic({ motion: { tempo: 1.5 } }, "inter");

  const occludedReport = fixtures.report(preset, changed, tempoOne);
  assert.equal(occludedReport.ok, false);
  assert.ok(
    occludedReport.issues.some((issue) => {
      return (
        issue.slotId === "labels.unmatched" &&
        issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(occludedReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, changed, tempoOne, 91);
  }, /labels\.unmatched/);

  const settledReport = fixtures.report(preset, changed, tempoFast);
  assert.equal(settledReport.ok, true, JSON.stringify(settledReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, changed, tempoFast, 91);
  });

  const heroZeroTheme = _patchSemantic(
    {
      motion: {
        tempo: 1.35,
        hero: 0,
        easingProfile: "authored",
        travel: { easing: [0.6, 0, 0.8, 0.4] },
      },
    },
    "inter",
  );
  const heroNonZeroControl = _patchSemantic(
    {
      motion: {
        tempo: 1.35,
        hero: 18,
        easingProfile: "authored",
        travel: { easing: [0.6, 0, 0.8, 0.4] },
      },
    },
    "inter",
  );
  const heroZeroReport = fixtures.report(preset, changed, heroZeroTheme);
  assert.equal(heroZeroReport.ok, false);
  assert.ok(
    heroZeroReport.issues.some((issue) => {
      return (
        issue.slotId === "labels.unmatched" &&
        issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(heroZeroReport.issues),
  );
  const heroControlReport = fixtures.report(
    preset,
    changed,
    heroNonZeroControl,
  );
  assert.equal(
    heroControlReport.ok,
    true,
    JSON.stringify(heroControlReport.issues),
  );
});

test("keyed row zipper attributes rough box accurately while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "labels.title", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "leftRows.0.key", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "leftRows.1.missingPartner",
        "sketch.box",
      ),
    JSON.stringify(roughBoxReport.issues),
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { chip: 12, scale: 3 },
      stroke: { default: 12, scale: 3 },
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
    return fixtures.render(preset, input, classicExtreme, 72);
  });
});
