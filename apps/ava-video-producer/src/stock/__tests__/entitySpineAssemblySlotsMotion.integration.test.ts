/** Motion easing, tempo, and rough-sketch checks for Entity Spine Assembly. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ReviewSpineSubscriptionFixtures as fixtures } from "./ReviewSpineSubscriptionFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "entity-spine-assembly";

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

test("entity spine assembly rejects travel easing outside unit interval while admitting valid tempo bounds", () => {
  const input = stockContracts[preset].defaultInput;
  const travelOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      travel: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const overshootReport = fixtures.report(preset, input, travelOvershoot);
  assert.equal(overshootReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      overshootReport,
      "entities.0.label",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        overshootReport,
        "contributions.0.value",
        "motion.travel.easing",
      ) &&
      _hasUnsupportedGeometry(
        overshootReport,
        "sums.0.value",
        "motion.travel.easing",
      ),
    JSON.stringify(overshootReport.issues),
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
      "field.label",
      "motion.easingProfiles.snappy",
    ) &&
      _hasUnsupportedGeometry(
        profileReport,
        "groups.0.entityId",
        "motion.easingProfiles.snappy",
      ),
    JSON.stringify(profileReport.issues),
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

test("entity spine assembly attributes rough box and rough shape accurately while preserving Classic admission", () => {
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
      "observations.0.id",
      "sketch.box",
    ) &&
      _hasUnsupportedGeometry(roughBoxReport, "entities.0.id", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "contributions.0.value",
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
      "observations.0.id",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "entities.0.label",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
  assert.equal(
    roughShapeReport.issues.some((issue) => {
      return (
        issue.slotId === "entities.2.label" ||
        issue.slotId === "field.label" ||
        issue.slotId === "copy.context"
      );
    }),
    false,
  );

  const noSourceRowsReport = fixtures.report(
    preset,
    { ...input, showSourceRows: false },
    _patchSemantic({ sketch: { shape: rough } }),
  );
  assert.equal(
    noSourceRowsReport.ok,
    true,
    JSON.stringify(noSourceRowsReport.issues),
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { chip: 24, scale: 3 },
      stroke: { default: 12, scale: 3 },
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
    return fixtures.render(preset, input, classicExtreme, 82);
  });
});
