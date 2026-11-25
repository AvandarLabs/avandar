/** Scope Aperture travel/reveal easing, tempo, stagger, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { RevenueBoundaryApertureSupportFixtures as fixtures } from "./RevenueBoundaryApertureSupportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "scope-aperture";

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

test("scope aperture rejects uncertified travel and reveal easings and catches slow-tempo crossing collisions", () => {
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
      "focusedQuestion",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "topics.0.label",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, defaultInput, travelOvershoot, 84);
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
      "broadTopic",
      "motion.reveal.easing",
    ) &&
      _hasUnsupportedGeometry(
        revealReport,
        "outsideLabel",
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
    [36, 84, 150].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, defaultInput, source, frame);
      });
    });
  });

  const changedInput = stockContracts[preset].fixtures[3].input;
  const slowTempoInter = _patchSemantic({ motion: { tempo: 0.8 } }, "inter");
  const slowReport = fixtures.report(preset, changedInput, slowTempoInter);
  assert.equal(slowReport.ok, false);
  assert.ok(
    slowReport.issues.some((issue) => {
      return (
        issue.slotId === "focusedQuestion" && issue.reason === "height-overflow"
      );
    }),
    "slow tempo delays excluded topic transit into focusedQuestion reveal window",
  );
});

test("scope aperture attributes rough box and rough shape while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "broadTopic", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "focusedQuestion",
        "sketch.box",
      ) &&
      _hasUnsupportedGeometry(roughBoxReport, "topics.0.label", "sketch.box"),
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
      "topics.0.label",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "focusedQuestion",
        "sketch.shape",
      ) &&
      !_hasUnsupportedGeometry(roughShapeReport, "broadTopic", "sketch.shape"),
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
    return fixtures.render(preset, input, classicExtreme, 84);
  });
});
