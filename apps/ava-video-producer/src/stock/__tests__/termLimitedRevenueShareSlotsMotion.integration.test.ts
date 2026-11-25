/** Term Limited Revenue Share travel easing, tempo, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { RevenueBoundaryApertureSupportFixtures as fixtures } from "./RevenueBoundaryApertureSupportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/TermLimitedRevenueShare/TermLimitedRevenueShare.schema";

const preset = "term-limited-revenue-share";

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

test("term limited revenue share rejects uncertified travel easings even with showAmounts false while admitting valid tempo", () => {
  const stackedHiddenAmounts: Input = {
    ...stockContracts[preset].defaultInput,
    arrangementLayout: "stacked",
    showAmounts: false,
  };
  const travelOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      travel: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const travelReport = fixtures.report(
    preset,
    stackedHiddenAmounts,
    travelOvershoot,
  );
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "periods.0.label",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "periods.1.label",
        "motion.travel.easing",
      ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "arrangement.termBoundaryLabel",
        "motion.travel.easing",
      ) &&
      !_hasUnsupportedGeometry(
        travelReport,
        "copy.example",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedHiddenAmounts, travelOvershoot, 80);
  });

  const profileOvershoot = _patchSemantic({
    motion: {
      easingProfile: "snappy",
      easingProfiles: { snappy: [0.3, -1, 0.7, 1] },
    },
  });
  const profileReport = fixtures.report(
    preset,
    stackedHiddenAmounts,
    profileOvershoot,
  );
  assert.ok(
    _hasUnsupportedGeometry(
      profileReport,
      "arrangement.termBoundaryLabel",
      "motion.easingProfiles.snappy",
    ),
    JSON.stringify(profileReport.issues),
  );

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach((motion) => {
    const source = _patchSemantic({ motion });
    const report = fixtures.report(preset, stackedHiddenAmounts, source);
    assert.equal(
      report.ok,
      true,
      `${JSON.stringify(motion)}:${JSON.stringify(report.issues)}`,
    );
    [12, 80, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, stackedHiddenAmounts, source, frame);
      });
    });
  });
});

test("term limited revenue share attributes rough box and rough shape accurately while preserving Classic admission", () => {
  const stackedInput: Input = {
    ...stockContracts[preset].defaultInput,
    arrangementLayout: "stacked",
    showAmounts: true,
  };
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    stackedInput,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "periods.0.label", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "periods.0.amounts.0",
        "sketch.box",
      ) &&
      !_hasUnsupportedGeometry(roughBoxReport, "ruler.start", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );

  const roughShapeReport = fixtures.report(
    preset,
    stackedInput,
    _patchSemantic({ sketch: { shape: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "arrangement.termBoundaryLabel",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "ruler.start",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(roughShapeReport, "ruler.end", "sketch.shape") &&
      !_hasUnsupportedGeometry(
        roughShapeReport,
        "periods.0.label",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      stroke: { scale: 3 },
      motion: {
        easingProfile: "authored",
        tempo: 0.8,
        travel: { easing: [0.3, -1, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(
    fixtures.report(preset, stockContracts[preset].defaultInput, classicExtreme)
      .ok,
    true,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(
      preset,
      stockContracts[preset].defaultInput,
      classicExtreme,
      80,
    );
  });
});
