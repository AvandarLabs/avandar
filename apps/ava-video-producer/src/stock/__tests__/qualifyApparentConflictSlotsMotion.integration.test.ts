/** Qualify Apparent Conflict travel/reveal easing, split, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "qualify-apparent-conflict";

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

test("qualify apparent conflict rejects uncertified travel and reveal easings while admitting tempo and hero bounds", () => {
  const input = stockContracts[preset].defaultInput;
  const travelOvershoot = _patchSemantic({
    stroke: { default: 0 },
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
      "statements.0.claim",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "statements.1.context",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );

  const revealUndershoot = _patchSemantic({
    stroke: { default: 0 },
    motion: {
      easingProfile: "authored",
      reveal: { easing: [0.3, -1, 0.7, 1] },
    },
  });
  const revealReport = fixtures.report(preset, input, revealUndershoot);
  assert.equal(revealReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "openingLabel",
      "motion.reveal.easing",
    ) &&
      _hasUnsupportedGeometry(
        revealReport,
        "statements.0.claim",
        "motion.reveal.easing",
      ),
    JSON.stringify(revealReport.issues),
  );

  const profileReport = fixtures.report(
    preset,
    input,
    _patchSemantic({
      stroke: { default: 0 },
      motion: {
        easingProfile: "snappy",
        easingProfiles: { snappy: [0.3, -1, 0.7, 1] },
      },
    }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      profileReport,
      "openingLabel",
      "motion.easingProfiles.snappy",
    ) &&
      _hasUnsupportedGeometry(
        profileReport,
        "statements.1.claim",
        "motion.easingProfiles.snappy",
      ),
    JSON.stringify(profileReport.issues),
  );

  [
    { tempo: 0.8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
    { hero: 0, tempo: 1 },
  ].forEach((motion) => {
    const report = fixtures.report(
      preset,
      input,
      _patchSemantic({ stroke: { default: 0 }, motion }),
    );
    assert.equal(
      report.ok,
      true,
      `${JSON.stringify(motion)}:${JSON.stringify(report.issues)}`,
    );
  });
});

test("qualify apparent conflict catches early-split context collision before statements finish separating", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    contextPlacement: "above" as const,
    statements: [
      { ...base.statements[0], context: "WWWWWWWWWWWWWWWWWWWWWW" },
      base.statements[1],
    ],
  };
  const sharedStyle = {
    stroke: { default: 0 },
    text: {
      graphic: {
        data: { weight: 700, letterSpacing: 0.1 },
        mark: { size: 160, weight: 700 },
      },
    },
  };
  const fastSplit = _patchSemantic(
    {
      ...sharedStyle,
      motion: {
        tempo: 1.5,
        easingProfile: "authored",
        travel: { easing: [0, 1, 0, 1] },
      },
    },
    "inter",
  );
  const slowSplit = _patchSemantic(
    {
      ...sharedStyle,
      motion: {
        tempo: 0.8,
        easingProfile: "authored",
        travel: { easing: [1, 0, 1, 0] },
      },
    },
    "inter",
  );
  const controlReport = fixtures.report(preset, input, fastSplit);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, fastSplit, 68);
  });

  const collisionReport = fixtures.report(preset, input, slowSplit);
  assert.equal(collisionReport.ok, false);
  assert.ok(
    collisionReport.issues.some((issue) => {
      return (
        issue.slotId === "statements.0.context" &&
        issue.reason === "word-overflow"
      );
    }),
    JSON.stringify(collisionReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, slowSplit, 68);
  }, /statements\.0\.context/);
});

test("qualify apparent conflict attributes rough shape accurately while admitting unused rough box and Classic extremes", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ stroke: { default: 0 }, sketch: { box: rough } }),
  );
  assert.equal(roughBoxReport.ok, true, JSON.stringify(roughBoxReport.issues));

  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ stroke: { default: 0 }, sketch: { shape: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughShapeReport, "openingLabel", "sketch.shape") &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "statements.0.claim",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "connectorLabel",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(roughShapeReport, "qualifier", "sketch.shape"),
    JSON.stringify(roughShapeReport.issues),
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      stroke: { default: 12, scale: 3 },
      motion: {
        easingProfile: "authored",
        tempo: 0.8,
        travel: { easing: [0.3, -1, 0.6, 2] },
        reveal: { easing: [0.3, -1, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 72);
  });
});
