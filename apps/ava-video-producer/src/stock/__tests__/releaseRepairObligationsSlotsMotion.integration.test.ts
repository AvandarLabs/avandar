import assert from "node:assert/strict";
import test from "node:test";
/** Motion easing, tempo, and rough-sketch checks for Release Repair. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { EvolutionReleaseFixtures as fixtures } from "./EvolutionReleaseFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "release-repair-obligations";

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

test("release repair obligations rejects travel overshoot and undershoot only when the artifact travels", () => {
  const readyInput = stockContracts[preset].defaultInput;
  const heldInput = {
    ...readyInput,
    issues: [
      { ...readyInput.issues[0], state: "open" as const },
      readyInput.issues[1],
    ],
  };
  const overshoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      travel: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const readyReport = fixtures.report(preset, readyInput, overshoot);
  assert.equal(readyReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      readyReport,
      "artifact.label",
      "motion.travel.easing",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      readyReport,
      "artifact.issues.0.ordinal",
      "motion.travel.easing",
    ),
  );
  assert.equal(
    readyReport.issues.some(propEq("slotId", "labels.example")),
    false,
  );
  const heldReport = fixtures.report(preset, heldInput, overshoot);
  assert.equal(heldReport.ok, true, JSON.stringify(heldReport.issues));

  const undershootProfile = _patchSemantic({
    motion: {
      easingProfile: "snappy",
      easingProfiles: { snappy: [0.3, -1, 0.7, 1] },
    },
  });
  const profileReport = fixtures.report(preset, readyInput, undershootProfile);
  assert.ok(
    _hasUnsupportedGeometry(
      profileReport,
      "artifact.issues.1.label",
      "motion.easingProfiles.snappy",
    ),
  );
});

test("release repair obligations rejects uncertified reveal easing and slow tempo extending connector fadeout past frame 91", () => {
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
      "recipientLabel",
      "motion.reveal.easing",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "register.1.owner",
      "motion.reveal.easing",
    ),
  );

  const slowTempo = _patchSemantic({ motion: { tempo: 0.8 } });
  const slowReport = fixtures.report(preset, input, slowTempo);
  assert.equal(slowReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(slowReport, "labels.register", "motion.tempo"),
  );
  assert.ok(
    _hasUnsupportedGeometry(slowReport, "register.1.label", "motion.tempo"),
  );

  const noFollowUps = stockContracts[preset].fixtures[1].input;
  assert.equal(fixtures.report(preset, noFollowUps, slowTempo).ok, true);
  assert.equal(
    fixtures.report(preset, input, _patchSemantic({ motion: { tempo: 1.5 } }))
      .ok,
    true,
  );
});

test("release repair obligations enforces rough box and conditional rough shape while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const minimumInput = stockContracts[preset].fixtures[1].input;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "artifact.label", "sketch.box"),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "recipientLabel", "sketch.box"),
  );

  const roughShapeSource = _patchSemantic({ sketch: { shape: rough } });
  const withShapes = fixtures.report(preset, input, roughShapeSource);
  assert.ok(
    _hasUnsupportedGeometry(
      withShapes,
      "artifact.issues.0.label",
      "sketch.shape",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(withShapes, "register.1.ordinal", "sketch.shape"),
  );
  const withoutShapes = fixtures.report(preset, minimumInput, roughShapeSource);
  assert.equal(withoutShapes.ok, true, JSON.stringify(withoutShapes.issues));

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { scale: 3 },
      stroke: { default: 12, outline: 12, heavy: 12, scale: 3 },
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
    return fixtures.render(preset, input, classicExtreme, 72);
  });
});
