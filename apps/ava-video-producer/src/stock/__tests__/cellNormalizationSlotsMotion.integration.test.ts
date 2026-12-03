import assert from "node:assert/strict";
import test from "node:test";
/** Cell Normalization travel easing, cross-fade tracking, and rough checks. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { NormalizationFocusLeaseSpliceFixtures as fixtures } from "./NormalizationFocusLeaseSpliceFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "cell-normalization";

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

test("cell normalization rejects uncertified travel easing on changed cells while admitting valid tempo bounds", () => {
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
      "rows.0.before",
      "motion.travel.easing",
    ) &&
      _hasUnsupportedGeometry(
        travelReport,
        "rows.1.before",
        "motion.travel.easing",
      ),
    JSON.stringify(travelReport.issues),
  );
  assert.equal(
    travelReport.issues.some(propEq("slotId", "rows.2.before")),
    false,
    "unchanged row has static tracking and no travel easing dependency",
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
      "rows.0.before",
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

test("cell normalization tightens generic before-cell glyph positions during mid-crossfade", () => {
  const input = stockContracts[preset].defaultInput;
  const source = fixtures.theme("inter");
  const extractLastX = (markup: string): number => {
    const match = markup.match(
      /<text[^>]*data-text-slot="rows\.0\.before"[^>]*>(.*?)<\/text>/s,
    );
    assert.ok(match, "rows.0.before generic text");
    const positions = [...match[1].matchAll(/<tspan x="([^"]+)"/g)].map(
      (entry) => {
        return Number(entry[1]);
      },
    );
    assert.ok(positions.length > 1);
    return positions[positions.length - 1];
  };
  const setupLastX = extractLastX(fixtures.render(preset, input, source, 36));
  const midLastX = extractLastX(fixtures.render(preset, input, source, 76));
  assert.ok(
    midLastX < setupLastX,
    `expected mid-crossfade x (${midLastX}) < setup x (${setupLastX})`,
  );
});

test("cell normalization attributes rough box and rough shape accurately while preserving Classic admission", () => {
  const input = stockContracts[preset].defaultInput;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(roughBoxReport, "rows.0.before", "sketch.box") &&
      _hasUnsupportedGeometry(roughBoxReport, "rows.2.retained", "sketch.box"),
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
      "headings.primary.original",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "rows.0.before",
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
    return fixtures.render(preset, input, classicExtreme, 76);
  });
});
