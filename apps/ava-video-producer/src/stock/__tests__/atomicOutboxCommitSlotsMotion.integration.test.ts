import assert from "node:assert/strict";
import test from "node:test";
/** Motion easing and rough-sketch checks for Atomic Outbox Commit. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { OutboxCacheDriftFixtures as fixtures } from "./OutboxCacheDriftFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "atomic-outbox-commit";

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

test("atomic outbox commit rejects travel overshoot and undershoot on authored and profile curves", () => {
  const input = stockContracts[preset].defaultInput;
  const overshoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      travel: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const overshootReport = fixtures.report(preset, input, overshoot);
  assert.equal(overshootReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      overshootReport,
      "change.recordLabel",
      "motion.travel.easing",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      overshootReport,
      "proposal.local.after",
      "motion.travel.easing",
    ),
  );

  const undershootProfile = _patchSemantic({
    motion: {
      easingProfile: "snappy",
      easingProfiles: { snappy: [0.3, -1, 0.7, 1] },
    },
  });
  const profileReport = fixtures.report(preset, input, undershootProfile);
  assert.ok(
    _hasUnsupportedGeometry(
      profileReport,
      "proposal.journal.id",
      "motion.easingProfiles.snappy",
    ),
  );
});

test("atomic outbox commit rejects uncertified reveal easing and commit-only entrance easing", () => {
  const input = stockContracts[preset].defaultInput;
  const revealOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      reveal: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const revealReport = fixtures.report(preset, input, revealOvershoot);
  assert.ok(
    _hasUnsupportedGeometry(
      revealReport,
      "labels.committed",
      "motion.reveal.easing",
    ),
  );

  const entranceOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      entrance: { easing: [0.3, -1, 0.7, 2] },
    },
  });
  const commitEntrance = fixtures.report(preset, input, entranceOvershoot);
  assert.ok(
    _hasUnsupportedGeometry(
      commitEntrance,
      "proposal.journal.id",
      "motion.entrance.easing",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      commitEntrance,
      "labels.committed",
      "motion.entrance.easing",
    ),
  );
  const abortEntrance = fixtures.report(
    preset,
    { ...input, outcome: "abort" as const },
    entranceOvershoot,
  );
  assert.equal(abortEntrance.ok, true, JSON.stringify(abortEntrance.issues));
});

test("atomic outbox commit enforces rough box and rough shape while preserving Classic admission", () => {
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
      "change.after.ticket",
      "sketch.box",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughBoxReport,
      "proposal.local.after",
      "sketch.box",
    ),
  );

  const roughShapeReport = fixtures.report(
    preset,
    input,
    _patchSemantic({ sketch: { shape: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "change.recordLabel",
      "sketch.shape",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "proposal.journal.after",
      "sketch.shape",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "proposal.journal.id",
      "sketch.shape",
    ),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "labels.committed",
      "sketch.shape",
    ),
  );
  assert.equal(
    roughShapeReport.issues.some(propEq("slotId", "change.after.ticket")),
    false,
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { scale: 3 },
      stroke: { default: 12, emphasis: 12, heavy: 12, scale: 3 },
      motion: {
        easingProfile: "authored",
        tempo: 0.8,
        reveal: { easing: [0.3, 2, 0.6, 2] },
        travel: { easing: [0.3, -1, 0.6, 2] },
        entrance: { easing: [0.3, -1, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, input, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, classicExtreme, 75);
  });
});
