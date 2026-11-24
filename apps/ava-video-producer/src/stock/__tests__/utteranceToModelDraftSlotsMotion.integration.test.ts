/** Motion easing, tempo, and rough-sketch checks for Utterance Draft. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { MeasuredSentenceFixtures as fixtures } from "./MeasuredSentenceFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "utterance-to-model-draft";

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

test("utterance to model draft rejects uncertified reveal easing on authored and profile curves", () => {
  const input = stockContracts[preset].defaultInput;
  const authoredOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      reveal: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const authoredReport = fixtures.report(preset, input, authoredOvershoot);
  assert.equal(authoredReport.ok, false);
  [
    "sentenceParts.0",
    "draft.entities.0.copy",
    "draft.entities.0.label",
    "review.status",
  ].forEach((slotId) => {
    assert.ok(
      _hasUnsupportedGeometry(authoredReport, slotId, "motion.reveal.easing"),
      slotId,
    );
  });
  assert.equal(
    authoredReport.issues.some((issue) => {
      return issue.slotId === "copy.source";
    }),
    false,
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
      "draft.entities.0.copy",
      "motion.easingProfiles.snappy",
    ),
  );
});

test("utterance to model draft rejects slow tempo extending phrase-copy fadeout past the next cue", () => {
  const input = stockContracts[preset].defaultInput;
  const slowReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ motion: { tempo: 0.8 } }),
  );
  assert.equal(slowReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      slowReport,
      "draft.entities.0.copy",
      "motion.tempo",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      slowReport,
      "draft.entities.0.label",
      "motion.tempo",
    ),
  );
  assert.equal(
    fixtures.report(preset, input, _patchSemantic({ motion: { tempo: 1.5 } }))
      .ok,
    true,
  );
});

test("utterance to model draft enforces rough box and conditional rough shape while preserving Classic admission", () => {
  const base = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };
  const roughBoxReport = fixtures.report(
    preset,
    base,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughBoxReport,
      "draft.entities.0.label",
      "sketch.box",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "review.note", "sketch.box"),
  );

  const roughShapeSource = _patchSemantic({ sketch: { shape: rough } });
  const pendingShape = fixtures.report(preset, base, roughShapeSource);
  assert.ok(
    _hasUnsupportedGeometry(pendingShape, "sentenceParts.0", "sketch.shape"),
  );
  assert.equal(
    pendingShape.issues.some((issue) => {
      return issue.slotId === "sentenceParts.3";
    }),
    false,
  );
  assert.equal(
    pendingShape.issues.some((issue) => {
      return issue.slotId === "review.status";
    }),
    false,
  );
  const acceptedShape = fixtures.report(
    preset,
    { ...base, review: { ...base.review, outcome: "accept" as const } },
    roughShapeSource,
  );
  assert.ok(
    _hasUnsupportedGeometry(acceptedShape, "review.status", "sketch.shape"),
  );
  assert.ok(
    _hasUnsupportedGeometry(acceptedShape, "review.note", "sketch.shape"),
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { cell: 24, scale: 3 },
      motion: {
        easingProfile: "authored",
        tempo: 0.8,
        reveal: { easing: [0.3, -1, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, base, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, base, classicExtreme, 60);
  });
});
