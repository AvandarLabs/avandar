/** Repeating Blocks To Table travel easing, tempo, and rough checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "repeating-blocks-to-table";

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

test("repeating blocks to table rejects uncertified travel easings while admitting valid tempo bounds", () => {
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
      "blocks.0.resultHeading",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "cells.0.0.value",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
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
      "blocks.0.resultHeading",
      "motion.easingProfiles.snappy",
    ) &&
      _hasUnsupportedGeometry(
        profileReport,
        "cells.0.0.fieldLabel",
        "motion.easingProfiles.snappy",
      ),
    JSON.stringify(profileReport.issues),
  );

  [
    { tempo: 0.8, panel: 8, staggerScale: 0 },
    { tempo: 1.5, staggerScale: 3 },
  ].forEach((motion) => {
    const report = fixtures.report(preset, input, _patchSemantic({ motion }));
    assert.equal(
      report.ok,
      true,
      `${JSON.stringify(motion)}:${JSON.stringify(report.issues)}`,
    );
  });

  const fastCompress = _patchSemantic(
    {
      motion: {
        tempo: 1,
        easingProfile: "authored",
        travel: { easing: [0, 0.85, 0.2, 1] },
      },
    },
    "inter",
  );
  const slowCompress = _patchSemantic(
    {
      motion: {
        tempo: 0.8,
        panel: 8,
        easingProfile: "authored",
        travel: { easing: [0.9, 0, 1, 0.1] },
      },
    },
    "inter",
  );
  assert.equal(fixtures.report(preset, input, fastCompress).ok, true);
  const cardOverlapReport = fixtures.report(preset, input, slowCompress);
  assert.equal(cardOverlapReport.ok, false);
  assert.ok(
    cardOverlapReport.issues.some((issue) => {
      return (
        issue.slotId === "cells.0.0.value" && issue.reason === "word-overflow"
      );
    }),
    JSON.stringify(cardOverlapReport.issues),
  );

  const longFade = _patchSemantic(
    { motion: { tempo: 0.8, panel: 30 } },
    "inter",
  );
  const fadeOverlapReport = fixtures.report(preset, input, longFade);
  assert.equal(fadeOverlapReport.ok, false);
  assert.ok(
    fadeOverlapReport.issues.some((issue) => {
      return (
        issue.slotId === "copy.result" && issue.reason === "height-overflow"
      );
    }),
    JSON.stringify(fadeOverlapReport.issues),
  );
});

test("repeating blocks to table enforces start-pose width and rejects checked SSR even on pre-compression frames", () => {
  const base = stockContracts[preset].defaultInput;
  const overflowInput = {
    ...base,
    blocks: [
      {
        ...base.blocks[0],
        cells: [
          { fieldId: "action", text: "WWWWWWWW WWWWWWWW gggggg" },
          base.blocks[0].cells[1],
        ],
      },
      base.blocks[1],
    ],
  };
  const spacingPatch = [
    {
      other: {
        video: {
          semantic: {
            text: { graphic: { data: { weight: 700, letterSpacing: 0.3 } } },
          },
        },
      },
    },
  ];
  const compactSource = getScopedVideoThemeSource({
    outer: fixtures.theme("inter", 1.35),
    inner: { patches: spacingPatch },
  });
  const tallSource = getScopedVideoThemeSource({
    outer: fixtures.theme("inter", 1.7),
    inner: { patches: spacingPatch },
  });
  assert.equal(fixtures.report(preset, overflowInput, compactSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, overflowInput, compactSource, 36);
  });
  assert.equal(fixtures.report(preset, overflowInput, tallSource).ok, false);
  assert.throws(() => {
    return fixtures.render(preset, overflowInput, tallSource, 36);
  }, /cells\.0\.0\.value/);
});

test("repeating blocks to table attributes rough box and rough shape accurately while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "fields.0.label", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "cells.0.0.value", "sketch.box"),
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
      "blocks.0.sourceHeading",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "blocks.0.resultHeading",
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
