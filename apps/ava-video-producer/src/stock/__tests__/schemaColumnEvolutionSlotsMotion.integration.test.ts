/** Motion easing, tempo, and rough-sketch checks for Schema Evolution. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { EvolutionReleaseFixtures as fixtures } from "./EvolutionReleaseFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "schema-column-evolution";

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

test("schema column evolution rejects travel overshoot and undershoot on authored and profile curves", () => {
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
      "fields.existingLabel",
      "motion.travel.easing",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      overshootReport,
      "evidenceLabel",
      "motion.travel.easing",
    ),
  );
  assert.equal(
    overshootReport.issues.some((issue) => {
      return issue.slotId === "phaseLabels.before";
    }),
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
      "laterRecord.label",
      "motion.easingProfiles.snappy",
    ),
  );
});

test("schema column evolution rejects uncertified reveal easing and slow tempo that overruns expansion or later-row cues", () => {
  const input = stockContracts[preset].defaultInput;
  const revealOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      reveal: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const revealReport = fixtures.report(preset, input, revealOvershoot);
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "phaseLabels.later",
      "motion.reveal.easing",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "earlierRecords.0.addedValue",
      "motion.reveal.easing",
    ),
  );

  const slowTempo = _patchSemantic({ motion: { tempo: 0.8 } });
  const slowReport = fixtures.report(preset, input, slowTempo);
  assert.equal(slowReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      slowReport,
      "earlierRecords.0.addedValue",
      "motion.tempo",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(slowReport, "phaseLabels.later", "motion.tempo"),
  );

  const slightlySlow = _patchSemantic({ motion: { tempo: 0.98 } });
  const withVersionLabels = fixtures.report(preset, input, slightlySlow);
  assert.ok(
    _hasUnsupportedGeometry(
      withVersionLabels,
      "phaseLabels.later",
      "motion.tempo",
    ),
  );
  const withoutVersionLabels = fixtures.report(
    preset,
    { ...input, showVersionLabels: false },
    slightlySlow,
  );
  assert.equal(
    withoutVersionLabels.ok,
    true,
    JSON.stringify(withoutVersionLabels.issues),
  );

  const fastTempo = _patchSemantic({ motion: { tempo: 1.5 } });
  assert.equal(fixtures.report(preset, input, fastTempo).ok, true);
});

test("schema column evolution enforces rough box and later-notch rough shape while preserving Classic admission", () => {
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
      "fields.existingLabel",
      "sketch.box",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "phaseLabels.before", "sketch.box"),
  );

  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { shape: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "laterRecord.label",
      "sketch.shape",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "laterRecord.id", "sketch.shape"),
  );
  assert.equal(
    roughShapeReport.issues.some((issue) => {
      return issue.slotId === "earlierRecords.0.label";
    }),
    false,
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { scale: 3 },
      stroke: { emphasis: 12, scale: 3 },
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
    return fixtures.render(preset, input, classicExtreme, 110);
  });
});
