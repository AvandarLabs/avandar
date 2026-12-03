import assert from "node:assert/strict";
import test from "node:test";
/** Motion easing, tempo, and rough-sketch checks for Field Conflict Choice. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { LockRefreshConflictFixtures as fixtures } from "./LockRefreshConflictFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "field-conflict-choice";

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

test("field conflict choice rejects travel and reveal easing outside unit interval while admitting valid tempo bounds", () => {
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
      "fields.0.label",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "fields.0.candidates.0.value",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );

  const revealProfile = _patchSemantic({
    motion: {
      easingProfile: "snappy",
      easingProfiles: { snappy: [0.3, -1, 0.7, 1] },
    },
  });
  const revealReport = fixtures.report(preset, input, revealProfile);
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "recordTitle",
      "motion.easingProfiles.snappy",
    ) &&
      _hasUnsupportedGeometry(
        revealReport,
        "fields.1.status",
        "motion.easingProfiles.snappy",
      ),
    JSON.stringify(revealReport.issues),
  );

  [0.8, 1.5].forEach((tempo) => {
    const report = fixtures.report(
      preset,
      input,
      _patchSemantic({ motion: { tempo } }),
    );
    assert.equal(
      report.ok,
      true,
      `tempo ${tempo}:${JSON.stringify(report.issues)}`,
    );
  });
});

test("field conflict choice attributes rough box and rough shape accurately while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "recordTitle", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "fields.0.candidates.0.value",
        "sketch.box",
      ) &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "fields.0.candidates.1.value",
        "sketch.box",
      ),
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
      "fields.0.candidates.0.value",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "fields.1.status",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
  assert.equal(
    roughShapeReport.issues.some(
      propEq("slotId", "fields.0.candidates.1.value"),
    ),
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
        travel: { easing: [0.3, -1, 0.6, 2] },
        reveal: { easing: [0.3, 2, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 77);
  });
});
