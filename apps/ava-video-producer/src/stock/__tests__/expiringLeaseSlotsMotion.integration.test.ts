/** Expiring Lease travel easing, hidden labels, and rough shape checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { NormalizationFocusLeaseSpliceFixtures as fixtures } from "./NormalizationFocusLeaseSpliceFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "expiring-lease";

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

test("expiring lease rejects uncertified travel easing while admitting valid tempo bounds and hidden-label mode", () => {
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
      "participants.0.label",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "copy.dock",
        "motion.travel.easing",
      ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "lifetime.unit",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );

  const hiddenReport = fixtures.report(
    preset,
    { ...input, showLabels: false },
    travelOvershoot,
  );
  assert.equal(hiddenReport.ok, true, "hidden labels emit no text slots");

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
      "copy.dock",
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

test("expiring lease attributes rough shape accurately while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { shape: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "participants.0.label",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(roughShapeReport, "copy.dock", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "lifetime.unit",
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
    return fixtures.render(preset, input, classicExtreme, 122);
  });
});
