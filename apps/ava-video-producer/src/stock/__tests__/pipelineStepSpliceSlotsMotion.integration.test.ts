/** Pipeline Step Splice travel/entrance easing, mid-drop, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { NormalizationFocusLeaseSpliceFixtures as fixtures } from "./NormalizationFocusLeaseSpliceFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "pipeline-step-splice";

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

test("pipeline step splice rejects uncertified travel and entrance easings while admitting valid tempo bounds", () => {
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
      "steps.0.label",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "steps.1.label",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );

  const entranceUndershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      entrance: { easing: [0.3, -1, 0.7, 1] },
    },
  });
  const entranceReport = fixtures.report(preset, input, entranceUndershoot);
  assert.equal(entranceReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      entranceReport,
      "preview.inputLabel",
      "motion.entrance.easing",
    ) &&
      _hasUnsupportedGeometry(
        entranceReport,
        "preview.outputValue",
        "motion.entrance.easing",
      ),
    JSON.stringify(entranceReport.issues),
  );

  const profileReport = fixtures.report(
    preset,
    input,
    _patchSemantic({
      motion: {
        easingProfile: "snappy",
        easingProfiles: { snappy: [0.3, -1, 0.7, 1] },
      },
    }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      profileReport,
      "steps.1.label",
      "motion.easingProfiles.snappy",
    ) &&
      _hasUnsupportedGeometry(
        profileReport,
        "preview.inputLabel",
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

test("pipeline step splice catches mid-drop inserted card occlusion at slow tempo and admits fast tempo", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    showPreview: false,
    steps: [
      { id: "read", label: "WWWWWWWWW", isInserted: false },
      { id: "trim", label: "Trim spaces", isInserted: true },
      { id: "save", label: "Save result", isInserted: false },
    ],
  };
  const slowCurve = _patchSemantic(
    {
      stroke: { default: 12, scale: 3 },
      motion: {
        tempo: 0.8,
        easingProfile: "authored",
        travel: { easing: [0, 0.65, 1, 0.65] },
      },
    },
    "inter",
  );
  const fastControl = _patchSemantic(
    {
      stroke: { default: 12, scale: 3 },
      motion: {
        tempo: 1.5,
        easingProfile: "authored",
        travel: { easing: [0, 0.65, 1, 0.65] },
      },
    },
    "inter",
  );
  const controlReport = fixtures.report(preset, input, fastControl);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, fastControl, 68);
  });

  const occludedReport = fixtures.report(preset, input, slowCurve);
  assert.equal(occludedReport.ok, false);
  assert.ok(
    occludedReport.issues.some((issue) => {
      return (
        issue.slotId === "steps.0.label" && issue.reason === "word-overflow"
      );
    }),
    JSON.stringify(occludedReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, slowCurve, 68);
  }, /steps\.0\.label/);
});

test("pipeline step splice attributes rough box and rough shape accurately while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "steps.1.label", "sketch.box") &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "preview.inputValue",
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
      "steps.1.label",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "preview.outputLabel",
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
        entrance: { easing: [0.3, -1, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 72);
  });
});
