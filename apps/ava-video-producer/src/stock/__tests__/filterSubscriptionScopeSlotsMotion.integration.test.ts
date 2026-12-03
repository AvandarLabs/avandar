import assert from "node:assert/strict";
import test from "node:test";
/** Motion easing, tempo, stagger, and rough-sketch checks for Subscription. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ReviewSpineSubscriptionFixtures as fixtures } from "./ReviewSpineSubscriptionFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "filter-subscription-scope";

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

test("filter subscription scope rejects travel and reveal easing outside unit interval while admitting valid tempo and stagger bounds", () => {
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
      "selectedCategory",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "copy.source",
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
      "views.0.label",
      "motion.easingProfiles.snappy",
    ) &&
      _hasUnsupportedGeometry(
        revealReport,
        "views.0.totalValue",
        "motion.easingProfiles.snappy",
      ),
    JSON.stringify(revealReport.issues),
  );
  assert.equal(
    revealReport.issues.some(propEq("slotId", "views.2.label")),
    false,
  );

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach((motion) => {
    const report = fixtures.report(preset, input, _patchSemantic({ motion }));
    assert.equal(
      report.ok,
      true,
      `${JSON.stringify(motion)}:${JSON.stringify(report.issues)}`,
    );
  });
});

test("filter subscription scope attributes rough box and rough shape accurately while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "selectedCategory", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "views.0.label", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "views.0.records.0.category",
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
      "metric.valueLabel",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "views.0.label",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
  assert.equal(
    roughShapeReport.issues.some((issue) => {
      return (
        issue.slotId === "selectedCategory" ||
        issue.slotId === "views.0.totalValue"
      );
    }),
    false,
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { cell: 12, card: 24, scale: 3 },
      stroke: { default: 12, scale: 3 },
      motion: {
        easingProfile: "authored",
        tempo: 0.8,
        staggerScale: 3,
        travel: { easing: [0.3, -1, 0.6, 2] },
        reveal: { easing: [0.3, 2, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 115);
  });
});
