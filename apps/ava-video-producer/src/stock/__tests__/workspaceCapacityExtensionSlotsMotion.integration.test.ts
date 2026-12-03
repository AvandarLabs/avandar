/** Motion easing boundary regressions for Workspace Capacity Extension. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralCaptionFixtures as fixtures } from "./GeneralCaptionFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "workspace-capacity-extension";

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

test("workspace capacity extension rejects undershooting and overshooting travel easing when expanding", () => {
  const input = stockContracts[preset].defaultInput;
  const expandSlots = [
    "copy.workspace",
    "copy.retained",
    "choice.label",
    "copy.example",
    "copy.pending",
    "existingResources.0.badge",
    "requestedResources.0.badge",
    "requestedResources.0.label",
  ];
  [
    [0.3, -1, 0.6, -1],
    [0.3, 2, 0.6, 2],
    [0.34, 1.56, 0.64, 1],
  ].forEach((curve) => {
    const source = _patchMotion({
      easingProfile: "authored",
      travel: { easing: curve },
    });
    const report = fixtures.report(preset, input, source);
    assert.equal(report.ok, false);
    expandSlots.forEach((slotId) => {
      assert.ok(
        _hasScaleArrive(report, slotId, "motion.travel.easing"),
        `${slotId}:${JSON.stringify(report.issues)}`,
      );
    });
    assert.throws(() => {
      return fixtures.render(preset, input, source, 113);
    }, /workspace-capacity-extension/);
  });

  const snappy = _patchMotion({
    easingProfile: "snappy",
    easingProfiles: { snappy: [0.3, -1, 0.7, 2] },
  });
  const snappyReport = fixtures.report(preset, input, snappy);
  assert.equal(snappyReport.ok, false);
  expandSlots.forEach((slotId) => {
    assert.ok(
      _hasScaleArrive(snappyReport, slotId, "motion.easingProfiles.snappy"),
      `${slotId}:${JSON.stringify(snappyReport.issues)}`,
    );
  });
});

test("workspace capacity extension rejects travel undershoot when keeping capacity on pending arrival slots", () => {
  const base = stockContracts[preset].defaultInput;
  const keepInput = {
    ...base,
    choice: { ...base.choice, decision: "keep" as const },
  };
  const source = _patchMotion({
    easingProfile: "authored",
    travel: { easing: [0.3, -1, 0.6, -1] },
  });
  const report = fixtures.report(preset, keepInput, source);
  assert.equal(report.ok, false);
  [
    "copy.example",
    "copy.pending",
    "requestedResources.0.badge",
    "requestedResources.0.label",
  ].forEach((slotId) => {
    assert.ok(
      _hasScaleArrive(report, slotId, "motion.travel.easing"),
      `${slotId}:${JSON.stringify(report.issues)}`,
    );
  });
  ["copy.workspace", "copy.retained", "existingResources.0.badge"].forEach(
    (slotId) => {
      assert.equal(
        report.issues.some((issue) => {
          return issue.slotId === slotId;
        }),
        false,
        `${slotId} stays static when decision is keep`,
      );
    },
  );
  assert.throws(() => {
    return fixtures.render(preset, keepInput, source, 26);
  }, /copy\.example/);
});

test("workspace capacity extension preserves Classic admission when travel curves overshoot", () => {
  const input = stockContracts[preset].defaultInput;
  const classicOvershoot = _patchMotion(
    {
      easingProfile: "authored",
      travel: { easing: [0.3, -1, 0.6, 2] },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicOvershoot).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicOvershoot, 113);
  });
});
