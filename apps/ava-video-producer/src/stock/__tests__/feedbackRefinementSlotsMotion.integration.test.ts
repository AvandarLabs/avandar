/** Motion easing boundary regressions for Feedback Refinement. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralCaptionFixtures as fixtures } from "./GeneralCaptionFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "feedback-refinement";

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

test("feedback refinement rejects overshooting travel easing for authored and profile curves", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    showRoundLabels: true,
  };
  const travelSlots = [
    "rounds.0.label",
    "rounds.0.draft",
    "rounds.0.revised",
    "rounds.0.feedback",
  ];
  const authored = _patchMotion({
    easingProfile: "authored",
    travel: { easing: [0.3, 2, 0.6, 2] },
  });
  const authoredReport = fixtures.report(preset, input, authored);
  assert.equal(authoredReport.ok, false);
  travelSlots.forEach((slotId) => {
    assert.ok(
      _hasScaleArrive(authoredReport, slotId, "motion.travel.easing"),
      `${slotId}:${JSON.stringify(authoredReport.issues)}`,
    );
  });
  assert.throws(() => {
    return fixtures.render(preset, input, authored, 115);
  }, /rounds\.0/);

  const snappy = _patchMotion({
    easingProfile: "snappy",
    easingProfiles: { snappy: [0.3, -1, 0.7, 2] },
  });
  const snappyReport = fixtures.report(preset, input, snappy);
  assert.equal(snappyReport.ok, false);
  travelSlots.forEach((slotId) => {
    assert.ok(
      _hasScaleArrive(snappyReport, slotId, "motion.easingProfiles.snappy"),
      `${slotId}:${JSON.stringify(snappyReport.issues)}`,
    );
  });
});

test("feedback refinement rejects undershooting and overshooting entrance easing on feedback notes", () => {
  const dense = stockContracts[preset].fixtures.find((fixture) => {
    return fixture.id === "dense";
  })!.input;
  [
    [0.3, -1, 0.6, -1],
    [0.3, 2, 0.6, 2],
  ].forEach((curve) => {
    const source = _patchMotion({
      easingProfile: "authored",
      entrance: { easing: curve },
    });
    const report = fixtures.report(preset, dense, source);
    assert.equal(report.ok, false);
    ["rounds.0.feedback", "rounds.1.feedback"].forEach((slotId) => {
      assert.ok(
        _hasScaleArrive(report, slotId, "motion.entrance.easing"),
        `${slotId}:${JSON.stringify(report.issues)}`,
      );
    });
    assert.equal(
      report.issues.some((issue) => {
        return issue.slotId === "rounds.0.draft";
      }),
      false,
    );
    assert.throws(() => {
      return fixtures.render(preset, dense, source, 94);
    }, /rounds\.0\.feedback/);
  });
});

test("feedback refinement preserves Classic admission with rough geometry, large scales, and overshooting curves", () => {
  const input = {
    ...stockContracts[preset].defaultInput,
    showRoundLabels: true,
  };
  const roughProfile = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };
  const classicOvershoot = getScopedVideoThemeSource({
    outer: getChartSource("arial", 1.5),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                sketch: { box: roughProfile, shape: roughProfile },
                corner: { cell: 48, scale: 3 },
                stroke: { default: 12, outline: 12, scale: 3 },
                motion: {
                  easingProfile: "authored",
                  travel: { easing: [0.3, 2, 0.6, 2] },
                  entrance: { easing: [0.3, -1, 0.6, -1] },
                },
              },
            },
          },
        },
      ],
    },
  });
  assert.equal(fixtures.report(preset, input, classicOvershoot).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicOvershoot, 115);
  });
});
