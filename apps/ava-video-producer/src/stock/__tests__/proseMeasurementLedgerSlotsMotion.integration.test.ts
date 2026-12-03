import assert from "node:assert/strict";
import test from "node:test";
/** Motion easing, tempo, and rough-sketch checks for Prose Ledger. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { MeasuredSentenceFixtures as fixtures } from "./MeasuredSentenceFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "prose-measurement-ledger";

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

test("prose measurement ledger rejects travel overshoot and undershoot on authored and profile curves", () => {
  const input = stockContracts[preset].defaultInput;
  const overshoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      travel: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const overshootReport = fixtures.report(preset, input, overshoot);
  assert.equal(overshootReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      overshootReport,
      "observations.subject.value",
      "motion.travel.easing",
    ),
  );
  assert.equal(
    overshootReport.issues.some(propEq("slotId", "copy.context")),
    false,
  );

  const undershootProfile = _patchSemantic({
    motion: {
      easingProfile: "snappy",
      easingProfiles: { snappy: [0.3, -1, 0.7, 1] },
    },
  });
  const profileReport = fixtures.report(preset, input, undershootProfile);
  assert.ok(
    _hasUnsupportedGeometry(
      profileReport,
      "observations.subject.movingLabel",
      "motion.easingProfiles.snappy",
    ),
  );
});

test("prose measurement ledger rejects uncertified reveal easing and slow tempo that extends descent past settled caption cue", () => {
  const input = stockContracts[preset].defaultInput;
  const revealOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      reveal: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const revealReport = fixtures.report(preset, input, revealOvershoot);
  assert.ok(
    _hasUnsupportedGeometry(revealReport, "sentence", "motion.reveal.easing"),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "copy.result",
      "motion.reveal.easing",
    ),
  );

  const slowTempo = _patchSemantic({ motion: { tempo: 0.8 } });
  const slowReport = fixtures.report(preset, input, slowTempo);
  assert.equal(slowReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      slowReport,
      "observations.subject.value",
      "motion.tempo",
    ),
  );
  const fastTempo = _patchSemantic({ motion: { tempo: 1.5 } });
  assert.equal(fixtures.report(preset, input, fastTempo).ok, true);
});

test("prose measurement ledger enforces rough box and conditional rough source-span shape while preserving Classic admission", () => {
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
      "observations.subject.value",
      "sketch.box",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "copy.result", "sketch.box"),
  );

  const roughShapeSource = _patchSemantic({ sketch: { shape: rough } });
  const withSpans = fixtures.report(
    preset,
    { ...input, showSourceSpans: true },
    roughShapeSource,
  );
  assert.ok(_hasUnsupportedGeometry(withSpans, "sentence", "sketch.shape"));
  const withoutSpans = fixtures.report(
    preset,
    { ...input, showSourceSpans: false },
    roughShapeSource,
  );
  assert.equal(withoutSpans.ok, true, JSON.stringify(withoutSpans.issues));

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { scale: 3 },
      motion: {
        easingProfile: "authored",
        tempo: 0.8,
        reveal: { easing: [0.3, 2, 0.6, 2] },
        travel: { easing: [0.3, -1, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 86);
  });
});
