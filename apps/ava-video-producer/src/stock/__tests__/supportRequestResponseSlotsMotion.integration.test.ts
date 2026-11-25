/** Support Request Response travel/reveal easing, tempo, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getSupportTimelineFromTheme } from "../presets/SupportRequestResponse/SupportRequestTextGeometry";
import { stockContracts } from "../registry/stockContracts";
import { RevenueBoundaryApertureSupportFixtures as fixtures } from "./RevenueBoundaryApertureSupportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "support-request-response";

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

test("support request response rejects uncertified travel and reveal easings while admitting valid tempo", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  const travelOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      travel: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const travelReport = fixtures.report(preset, defaultInput, travelOvershoot);
  assert.equal(travelReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      travelReport,
      "people.colleague",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "labels.shared",
        "motion.travel.easing",
      ) &&
      !_hasUnsupportedGeometry(
        travelReport,
        "requestText",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, defaultInput, travelOvershoot, 105);
  });

  const revealOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      reveal: { easing: [0.3, -1, 0.7, 1] },
    },
  });
  const revealReport = fixtures.report(preset, defaultInput, revealOvershoot);
  assert.equal(revealReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "requestText",
      "motion.reveal.easing",
    ) &&
      _hasUnsupportedGeometry(
        revealReport,
        "response.text",
        "motion.reveal.easing",
      ),
    JSON.stringify(revealReport.issues),
  );

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach((motion) => {
    const source = _patchSemantic({ motion });
    const report = fixtures.report(preset, defaultInput, source);
    assert.equal(
      report.ok,
      true,
      `${JSON.stringify(motion)}:${JSON.stringify(report.issues)}`,
    );
    [43, 105, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, defaultInput, source, frame);
      });
    });
  });
});

test("support request response attributes rough box and rough shape while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "requestText", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "response.text", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "labels.shared", "sketch.box") &&
      !_hasUnsupportedGeometry(roughBoxReport, "labels.example", "sketch.box"),
    JSON.stringify(roughBoxReport.issues),
  );

  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { shape: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "task.label", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "people.colleague",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "people.requester",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(roughShapeReport, "requestText", "sketch.shape"),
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
    return fixtures.render(preset, input, classicExtreme, 105);
  });
});

test("support request response matches Motion.ramp for zero-duration reveal, whip, and sheet ramps", () => {
  fixtures.validateDocument({
    atomic: { duration: { instant: 0 } },
    semantic: {
      motion: {
        reveal: { duration: "$atomic.duration.instant" },
        whip: "$atomic.duration.instant",
        sheet: "$atomic.duration.instant",
        panel: "$atomic.duration.instant",
      },
    },
  });
  const input = stockContracts[preset].defaultInput;
  const zeroDurationSource = _patchSemantic(
    { motion: { reveal: { duration: 0 }, whip: 0, sheet: 0 } },
    "inter",
  );
  const resolved = makeResolvedVideoThemeFromSource(zeroDurationSource);
  const timeline = getSupportTimelineFromTheme(input, resolved);
  const frame0 = timeline.find((pose) => {
    return pose.frame === 0;
  });
  const frame90 = timeline.find((pose) => {
    return pose.frame === 90;
  });
  assert.ok(frame0, "timeline includes frame 0");
  assert.equal(frame0.requestVisible, true);
  assert.equal(frame0.worktableVisible, true);
  assert.equal(frame0.participantsVisible, true);
  assert.equal(frame0.sharedVisible, true);
  assert.equal(frame0.chairVisible, false);
  assert.equal(frame0.handX, 570);
  assert.equal(frame0.handY, 365);
  assert.ok(frame90, "timeline includes frame 90");
  assert.equal(frame90.sharedVisible, true);
  assert.equal(frame90.chairVisible, true);
  assert.equal(frame90.handX, 570);
  assert.equal(frame90.handY, 365);

  const report = fixtures.report(preset, input, zeroDurationSource);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  [0, 90].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(preset, input, zeroDurationSource, frame);
    });
  });
});
