/** Schema Plan Local Execution motion easing, mid-drop, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { ReviewPushdownCachePlanFixtures as fixtures } from "./ReviewPushdownCachePlanFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "schema-plan-local-execution";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: fixtures.theme(font, 1.5),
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

test("schema plan local execution rejects uncertified travel easing while admitting valid tempo bounds", () => {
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
      "outbound.question",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "inbound.planLabel",
        "motion.travel.easing",
      ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "boundaryLabels.outbound",
        "motion.travel.easing",
      ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "localRows.0.category",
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
      "outbound.question",
      "motion.easingProfiles.snappy",
    ) &&
      _hasUnsupportedGeometry(
        profileReport,
        "localRows.categoryHeader",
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

test("schema plan local execution catches mid-drop outbound card occlusion at slow tempo and admits fast tempo", () => {
  const input = stockContracts[preset].defaultInput;
  const slowLaggingDrop = _patchSemantic(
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

  const occludedReport = fixtures.report(preset, input, slowLaggingDrop);
  assert.equal(occludedReport.ok, false);
  assert.ok(
    occludedReport.issues.some((issue) => {
      return (
        issue.slotId === "boundaryLabels.outbound" &&
        issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(occludedReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, slowLaggingDrop, 55);
  }, /boundaryLabels\.outbound/);

  const controlReport = fixtures.report(preset, input, fastControl);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, fastControl, 55);
  });

  const whitespaceMeasureInput = {
    ...input,
    columns: { category: "Team", measure: " " },
    boundaryLabels: { ...input.boundaryLabels, outbound: " ", inbound: " " },
    rows: [
      { id: "r1", category: "North", value: 99.12345678901234 },
      { id: "r2", category: "South", value: 5 },
    ],
  };
  const slowRowOcclusion = _patchSemantic(
    {
      text: { graphic: { data: { letterSpacing: 0.25 } } },
      motion: {
        tempo: 0.8,
        easingProfile: "authored",
        travel: { easing: [0, 0.5, 1, 0.5] },
      },
    },
    "inter",
  );
  const fastRowControl = _patchSemantic(
    {
      text: { graphic: { data: { letterSpacing: 0.25 } } },
      motion: {
        tempo: 1.5,
        easingProfile: "authored",
        travel: { easing: [0, 0.5, 1, 0.5] },
      },
    },
    "inter",
  );
  assert.equal(
    fixtures.report(preset, whitespaceMeasureInput, fastRowControl).ok,
    true,
    "passing fast-tempo control with whitespace measure header",
  );
  const rowOccludedReport = fixtures.report(
    preset,
    whitespaceMeasureInput,
    slowRowOcclusion,
  );
  assert.equal(rowOccludedReport.ok, false);
  assert.ok(
    rowOccludedReport.issues.some((issue) => {
      return (
        issue.slotId === "localRows.0.value" &&
        issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(rowOccludedReport.issues),
  );
});

test("schema plan local execution attributes rough box and rough shape accurately while preserving Classic admission", () => {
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
      "outbound.question",
      "sketch.box",
    ) &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "localRows.0.category",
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
      "boundaryLabels.local",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "localRows.0.value",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "boundaryLabels.result",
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
    return fixtures.render(preset, input, classicExtreme, 80);
  });
});
