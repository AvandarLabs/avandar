/** Motion easing, tempo, and rough-sketch checks for Duplicate Review Stack. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ReviewSpineSubscriptionFixtures as fixtures } from "./ReviewSpineSubscriptionFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "duplicate-review-stack";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _hasIssue(
  report: TextFitReport,
  slotId: string,
  reason: string,
): boolean {
  return report.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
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

test("duplicate review stack rejects entrance easing outside unit interval while admitting valid tempo bounds", () => {
  const stackInput = stockContracts[preset].defaultInput;
  const pairInput = stockContracts[preset].fixtures[3].input;
  const entranceOvershoot = _patchSemantic({
    motion: {
      easingProfile: "authored",
      entrance: { easing: [0.3, 2, 0.6, 2] },
    },
  });
  const overshootReport = fixtures.report(
    preset,
    stackInput,
    entranceOvershoot,
  );
  assert.equal(overshootReport.ok, false);
  assert.ok(
    _hasUnsupportedGeometry(
      overshootReport,
      "groups.0.records.0.comparisonValue",
      "motion.entrance.easing",
    ) &&
      _hasUnsupportedGeometry(
        overshootReport,
        "groups.0.alternatives",
        "motion.entrance.easing",
      ),
    JSON.stringify(overshootReport.issues),
  );

  const profileUndershoot = _patchSemantic({
    motion: {
      easingProfile: "snappy",
      easingProfiles: { snappy: [0.3, -1, 0.7, 1] },
    },
  });
  const pairReport = fixtures.report(preset, pairInput, profileUndershoot);
  assert.ok(
    _hasUnsupportedGeometry(
      pairReport,
      "comparisonFieldLabel",
      "motion.easingProfiles.snappy",
    ) &&
      _hasUnsupportedGeometry(
        pairReport,
        "groups.0.records.1.role",
        "motion.easingProfiles.snappy",
      ),
    JSON.stringify(pairReport.issues),
  );

  [0.8, 1.5].forEach((tempo) => {
    const validTempo = _patchSemantic({ motion: { tempo } });
    const stackOk = fixtures.report(preset, stackInput, validTempo);
    const pairOk = fixtures.report(preset, pairInput, validTempo);
    assert.equal(
      stackOk.ok && pairOk.ok,
      true,
      `tempo ${tempo}:${JSON.stringify([...stackOk.issues, ...pairOk.issues])}`,
    );
  });
});

test("duplicate review stack attributes rough box and rough shape accurately while preserving Classic admission", () => {
  const stackInput = stockContracts[preset].defaultInput;
  const pairInput = stockContracts[preset].fixtures[3].input;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };

  const roughBoxReport = fixtures.report(
    preset,
    stackInput,
    _patchSemantic({ sketch: { box: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughBoxReport,
      "groups.0.records.0.comparisonValue",
      "sketch.box",
    ) &&
      _hasUnsupportedGeometry(
        roughBoxReport,
        "groups.0.alternatives",
        "sketch.box",
      ),
    JSON.stringify(roughBoxReport.issues),
  );
  assert.equal(
    roughBoxReport.issues.some((issue) => {
      return (
        issue.slotId === "title" || issue.slotId === "comparisonFieldLabel"
      );
    }),
    false,
  );

  const roughShapeReport = fixtures.report(
    preset,
    pairInput,
    _patchSemantic({ sketch: { shape: rough } }),
  );
  assert.ok(
    _hasUnsupportedGeometry(
      roughShapeReport,
      "comparisonFieldLabel",
      "sketch.shape",
    ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "groups.0.label",
        "sketch.shape",
      ) &&
      _hasUnsupportedGeometry(
        roughShapeReport,
        "groups.0.records.0.role",
        "sketch.shape",
      ),
    JSON.stringify(roughShapeReport.issues),
  );
  assert.equal(
    roughShapeReport.issues.some((issue) => {
      return issue.slotId === "groups.0.records.0.comparisonValue";
    }),
    false,
  );

  const classicExtreme = _patchSemantic(
    {
      sketch: { box: rough, shape: rough },
      corner: { scale: 3 },
      stroke: { default: 12, emphasis: 12, scale: 3 },
      motion: {
        easingProfile: "authored",
        tempo: 0.8,
        entrance: { easing: [0.3, -1, 0.6, 2] },
        reveal: { easing: [0.3, 2, 0.6, 2] },
      },
    },
    "arial",
  );
  assert.equal(fixtures.report(preset, pairInput, classicExtreme).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, pairInput, classicExtreme, 85);
  });
});

test("duplicate review stack catches mid-fold role collisions at frame 91 and alternatives occlusion at frame 100 under tempo 0.8", () => {
  const maxFixture = stockContracts[preset].fixtures[2].input;
  const pairThreeRecords = {
    ...maxFixture,
    title: "Review",
    comparisonFieldLabel: "Code",
    finalView: "comparison-pair" as const,
    groups: maxFixture.groups.map((group, groupIndex) => {
      return {
        ...group,
        label: `Group ${groupIndex}`,
        records: group.records.map((_record, recordIndex) => {
          return {
            id: `G${groupIndex}R${recordIndex}`,
            label: `Item ${recordIndex}`,
            comparisonValue: `CODE-${groupIndex}`,
          };
        }),
        retainedId: `G${groupIndex}R0`,
      };
    }),
    labels: {
      retained: "Retained",
      unresolved: "Review",
      alternatives: "WWWWWWWW WWWWWWWWWW WWWWWWWW",
    },
  };
  const linearFor = (tempo: number) => {
    return _patchSemantic(
      {
        text: { graphic: { data: { letterSpacing: 0.4, weight: "700" } } },
        motion: {
          tempo,
          easingProfile: "authored",
          entrance: { easing: [0, 0, 1, 1] },
        },
      },
      "inter",
      1.6,
    );
  };
  const slowRole = fixtures.report(preset, pairThreeRecords, linearFor(0.8));
  assert.equal(slowRole.ok, false);
  assert.ok(
    _hasIssue(slowRole, "groups.1.records.2.role", "height-overflow") &&
      _hasIssue(slowRole, "groups.0.records.2.role", "height-overflow"),
    JSON.stringify(slowRole.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, pairThreeRecords, linearFor(0.8), 91);
  }, /groups\.[01]\.records\.2\.role/);
  const fastRole = fixtures.report(preset, pairThreeRecords, linearFor(1.5));
  assert.equal(fastRole.ok, true, JSON.stringify(fastRole.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, pairThreeRecords, linearFor(1.5), 91);
  });

  const stackThreeRecords = {
    ...stockContracts[preset].defaultInput,
    finalView: "offset-stack" as const,
    groups: [
      {
        id: "g0",
        label: "Possible match",
        records: [
          { id: "A1", label: "Paper stock", comparisonValue: "PAPER-01" },
          { id: "A2", label: "Paper register", comparisonValue: "PAPER-01" },
          { id: "A3", label: "Paper ledger", comparisonValue: "PAPER-01" },
        ],
        retainedId: "A1",
      },
    ],
  };
  const easeInFor = (tempo: number) => {
    return _patchSemantic(
      {
        motion: {
          tempo,
          easingProfile: "authored",
          entrance: { easing: [0.8, 0, 1, 1] },
        },
      },
      "inter",
    );
  };
  const slowAlt = fixtures.report(preset, stackThreeRecords, easeInFor(0.8));
  assert.equal(slowAlt.ok, false);
  assert.ok(
    _hasIssue(slowAlt, "groups.0.alternatives", "height-overflow"),
    JSON.stringify(slowAlt.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackThreeRecords, easeInFor(0.8), 100);
  }, /groups\.0\.alternatives/);
  const fastAlt = fixtures.report(preset, stackThreeRecords, easeInFor(1.5));
  assert.equal(fastAlt.ok, true, JSON.stringify(fastAlt.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, stackThreeRecords, easeInFor(1.5), 100);
  });
});
