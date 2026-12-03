import assert from "node:assert/strict";
import test from "node:test";
/** Motion easing, tempo, and rough-sketch checks for Ordered Lock. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { LockRefreshConflictFixtures as fixtures } from "./LockRefreshConflictFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "ordered-lock-acquisition";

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

test("ordered lock acquisition rejects travel overshoot and undershoot on authored and profile curves while admitting valid tempo bounds", () => {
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
      "operations.1.requests.1.label",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        overshootReport,
        "resources.0.id",
        "motion.travel.easing",
      ) &&
      _hasUnsupportedGeometry(
        overshootReport,
        "copy.context",
        "motion.travel.easing",
      ),
    JSON.stringify(overshootReport.issues),
  );

  const longBeforeInput = {
    ...input,
    copy: { ...input.copy, before: `${"W".repeat(28)} g` },
  };
  const longBeforeReport = fixtures.report(preset, longBeforeInput, overshoot);
  assert.ok(
    _hasUnsupportedGeometry(
      longBeforeReport,
      "copy.before",
      "motion.travel.easing",
    ),
    JSON.stringify(longBeforeReport.issues),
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
      "operations.0.label",
      "motion.easingProfiles.snappy",
    ),
    JSON.stringify(profileReport.issues),
  );

  [0.8, 1.5].forEach((tempo) => {
    const validTempo = _patchSemantic({ motion: { tempo } });
    const report = fixtures.report(preset, input, validTempo);
    assert.equal(
      report.ok,
      true,
      `tempo ${tempo}:${JSON.stringify(report.issues)}`,
    );
  });
});

test("ordered lock acquisition attributes rough box and rough shape accurately while preserving Classic admission", () => {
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
      "resources.0.label",
      "sketch.box",
    ) &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "operations.0.requests.0.id",
        "sketch.box",
      ) &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "operations.0.originalOrder.0",
        "sketch.box",
      ),
    JSON.stringify(roughBoxReport.issues),
  );
  assert.equal(
    roughBoxReport.issues.some(propEq("slotId", "operations.0.label")),
    false,
  );

  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { shape: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "resources.0.id",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "operations.0.label",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "operations.0.requests.0.label",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
  assert.equal(
    roughShapeReport.issues.some((issue) => {
      return issue.slotId === "copy.before" || issue.slotId === "copy.context";
    }),
    false,
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { scale: 3 },
      stroke: { default: 12, emphasis: 12, heavy: 12, scale: 3 },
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
    return fixtures.render(preset, input, classicExtreme, 61);
  });
});
