/** Predicate Pushdown Boundary motion easing, mid-travel, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ReviewPushdownCachePlanFixtures as fixtures } from "./ReviewPushdownCachePlanFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "predicate-pushdown-boundary";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
): VideoThemeSource {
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

test("predicate pushdown boundary rejects uncertified travel/reveal easing while admitting valid tempo bounds", () => {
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
      "predicate.label",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "labels.condition",
        "motion.travel.easing",
      ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "transferRows.0.id",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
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
      "predicate.unit",
      "motion.easingProfiles.snappy",
    ) &&
      _hasUnsupportedGeometry(
        profileReport,
        "ledger.transferred.label",
        "motion.easingProfiles.snappy",
      ),
    JSON.stringify(profileReport.issues),
  );

  [{ tempo: 0.8 }, { tempo: 1.5 }].forEach((motion) => {
    const report = fixtures.report(preset, input, _patchSemantic({ motion }));
    assert.equal(
      report.ok,
      true,
      `${JSON.stringify(motion)}:${JSON.stringify(report.issues)}`,
    );
  });
});

test("predicate pushdown boundary catches mid-motion predicate occlusion of labels.condition at slow tempo and admits fast tempo", () => {
  const input = stockContracts[preset].defaultInput;
  const slowLaggingTravel = _patchSemantic(
    {
      motion: {
        tempo: 0.8,
        easingProfile: "authored",
        travel: { easing: [0.9, 0, 0.95, 0.1] },
      },
    },
    "inter",
  );
  const fastControl = _patchSemantic(
    {
      motion: {
        tempo: 1.5,
        easingProfile: "authored",
        travel: { easing: [0.9, 0, 0.95, 0.1] },
      },
    },
    "inter",
  );

  const occludedReport = fixtures.report(preset, input, slowLaggingTravel);
  assert.equal(occludedReport.ok, false);
  assert.ok(
    occludedReport.issues.some((issue) => {
      return (
        issue.slotId === "labels.condition" && issue.reason === "word-overflow"
      );
    }),
    JSON.stringify(occludedReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, slowLaggingTravel, 51);
  }, /labels\.condition/);

  const controlReport = fixtures.report(preset, input, fastControl);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, fastControl, 51);
  });
});

test("predicate pushdown boundary attributes rough box and rough shape accurately while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "predicate.label", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "sourceRows.0.id", "sketch.box"),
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
      "labels.source",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "ledger.excluded.label",
        "sketch.shape",
      ),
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
    return fixtures.render(preset, input, classicExtreme, 110);
  });
});
