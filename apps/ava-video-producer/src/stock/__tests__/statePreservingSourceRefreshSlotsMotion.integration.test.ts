/** Motion easing, tempo, and rough-sketch checks for Source Refresh. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { LockRefreshConflictFixtures as fixtures } from "./LockRefreshConflictFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "state-preserving-source-refresh";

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

test("state preserving source refresh rejects travel and reveal easing outside unit interval while admitting valid tempo bounds", () => {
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
      "records.0.sourceLabel",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "records.1.outcome",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );

  const revealUndershoot = _patchSemantic({
    motion: {
      easingProfile: "snappy",
      easingProfiles: { snappy: [0.3, -1, 0.7, 1] },
    },
  });
  const revealReport = fixtures.report(preset, input, revealUndershoot);
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "records.0.status",
      "motion.easingProfiles.snappy",
    ) &&
      _hasUnsupportedGeometry(
        revealReport,
        "records.0.sourceLabel",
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

test("state preserving source refresh attributes rough box and rough shape accurately while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };
  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "records.0.id", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "records.0.status",
        "sketch.box",
      ) &&
      _hasUnsupportedGeometry(roughBoxReport, "writeCount", "sketch.box"),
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
      "records.0.label",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "records.0.status",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(roughShapeReport, "writeCount", "sketch.shape"),
    JSON.stringify(roughShapeReport.issues),
  );
  assert.equal(
    roughShapeReport.issues.some((issue) => {
      return (
        issue.slotId === "copy.before" ||
        issue.slotId === "labels.derived" ||
        issue.slotId === "labels.human"
      );
    }),
    false,
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { chip: 36, scale: 3 },
      stroke: { default: 12, scale: 3 },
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
    return fixtures.render(preset, input, classicExtreme, 80);
  });
});
