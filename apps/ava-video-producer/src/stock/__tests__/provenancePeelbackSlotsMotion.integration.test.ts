/** Motion easing boundary regressions for Provenance Peelback. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralPdfProvenanceFixtures as fixtures } from "./GeneralPdfProvenanceFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "provenance-peelback";

function _patchMotion(motion: Record<string, unknown>, font = "figtreeStudio") {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, 1.5),
    inner: { patches: [{ other: { video: { semantic: { motion } } } }] },
  });
}

function _hasScaleArrive(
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

test("provenance peelback rejects overshooting and undershooting travel easing for authored and profile curves", () => {
  const input = stockContracts[preset].defaultInput;
  const affectedSlots = [
    "summary.label",
    "summary.text",
    "citationLabel",
    "sources.0.title",
    "sources.0.locator",
    "sources.0.excerpt",
    "sources.1.title",
    "sources.1.locator",
    "sources.1.excerpt",
  ];
  [
    [0.3, 2, 0.6, 2],
    [0.3, -1, 0.6, -1],
  ].forEach((curve) => {
    const source = _patchMotion({
      easingProfile: "authored",
      travel: { easing: curve },
    });
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, false);
    affectedSlots.forEach((slotId) => {
      assert.ok(
        _hasScaleArrive(report, slotId, "motion.travel.easing"),
        `${slotId}:${JSON.stringify(report.issues)}`,
      );
    });
    assert.throws(() => {
      return fixtures.render(preset, input, source, 72);
    }, /summary\.label|sources\.0/);
  });

  const snappy = _patchMotion({
    easingProfile: "snappy",
    easingProfiles: { snappy: [0.3, -1, 0.7, 2] },
  });
  const snappyReport = fixtures.report(preset, input, snappy);
  assert.equal(snappyReport.ok, false);
  affectedSlots.forEach((slotId) => {
    assert.ok(
      _hasScaleArrive(snappyReport, slotId, "motion.easingProfiles.snappy"),
    );
  });
});

test("provenance peelback preserves Classic admission under rough geometry, thick hairlines, and overshooting travel", () => {
  const input = stockContracts[preset].defaultInput;
  const roughProfile = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };
  const classicExtreme = getScopedVideoThemeSource({
    outer: getChartSource("arial", 1.5),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                sketch: { box: roughProfile, shape: roughProfile },
                corner: { scale: 3 },
                stroke: { hairline: 12, scale: 3 },
                motion: {
                  easingProfile: "authored",
                  travel: { easing: [0.3, 2, 0.6, 2] },
                },
              },
            },
          },
        },
      ],
    },
  });
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 150);
  });
});
