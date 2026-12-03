/** Readiness Latch travel/reveal easing, gate passage, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "readiness-latch";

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

test("readiness latch rejects uncertified travel and reveal easings while admitting tempo and whip bounds", () => {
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
      "sharedAction",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "copy.held",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );

  const revealUndershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      reveal: { easing: [0.3, -1, 0.7, 1] },
    },
  });
  const revealReport = fixtures.report(preset, input, revealUndershoot);
  assert.equal(revealReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "participants.0.ready",
      "motion.reveal.easing",
    ),
    JSON.stringify(revealReport.issues),
  );

  const profileReport = fixtures.report(
    preset,
    input,
    _patchSemantic({
      motion: {
        easingProfile: "snappy",
        easingProfiles: { snappy: [0.3, -1, 0.7, 1] },
      },
    }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      profileReport,
      "sharedAction",
      "motion.easingProfiles.snappy",
    ) &&
      _hasUnsupportedGeometry(
        profileReport,
        "participants.0.ready",
        "motion.easingProfiles.snappy",
      ),
    JSON.stringify(profileReport.issues),
  );

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
    { whip: 0, tempo: 1 },
  ].forEach((motion) => {
    const report = fixtures.report(preset, input, _patchSemantic({ motion }));
    assert.equal(
      report.ok,
      true,
      `${JSON.stringify(motion)}:${JSON.stringify(report.issues)}`,
    );
  });

  const minimalHidden = {
    ...stockContracts[preset].fixtures[3].input,
    showParticipantStates: false,
    showWorkValues: false,
  };
  assert.equal(
    fixtures.report(preset, minimalHidden, fixtures.theme("inter")).ok,
    true,
  );
  const hiddenTravelReport = fixtures.report(
    preset,
    minimalHidden,
    travelOvershoot,
  );
  assert.equal(hiddenTravelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      hiddenTravelReport,
      "participants.0.label",
      "motion.travel.easing",
    ),
    JSON.stringify(hiddenTravelReport.issues),
  );
  const hiddenRevealReport = fixtures.report(
    preset,
    minimalHidden,
    revealUndershoot,
  );
  assert.equal(hiddenRevealReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      hiddenRevealReport,
      "participants.0.label",
      "motion.reveal.easing",
    ),
    JSON.stringify(hiddenRevealReport.issues),
  );
});

test("readiness latch catches slow-opening gate occlusion during result travel and admits fast-opening gate", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    sharedAction: "Example curtain cue line two",
  };
  const fastGate = _patchSemantic(
    {
      motion: {
        tempo: 1.5,
        whip: 6,
        easingProfile: "authored",
        travel: { easing: [0, 0.85, 0.2, 1] },
      },
    },
    "inter",
  );
  const slowGate = _patchSemantic(
    {
      motion: {
        tempo: 0.8,
        whip: 60,
        easingProfile: "authored",
        travel: { easing: [0.9, 0, 1, 0.1] },
      },
    },
    "inter",
  );
  const controlReport = fixtures.report(preset, input, fastGate);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, fastGate, 138);
  });

  const occludedReport = fixtures.report(preset, input, slowGate);
  assert.equal(occludedReport.ok, false);
  assert.ok(
    occludedReport.issues.some((issue) => {
      return (
        issue.slotId === "sharedAction" && issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(occludedReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, slowGate, 138);
  }, /sharedAction/);
});

test("readiness latch attributes rough box and rough shape accurately while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "sharedAction", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "copy.held", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );

  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { shape: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "participants.0.ready",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(roughShapeReport, "sharedAction", "sketch.shape"),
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
        reveal: { easing: [0.3, -1, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 138);
  });
});
