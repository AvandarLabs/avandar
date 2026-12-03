import assert from "node:assert/strict";
import test from "node:test";
/** Motion easing, tempo, and rough-sketch checks for Duplicate Review Stack. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ReviewSpineSubscriptionFixtures as fixtures } from "./ReviewSpineSubscriptionFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "duplicate-review-stack";
const longAlt = "WWWWWWWW WWWWWWWWWW WWWWWWWW";

function _patch(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
) {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, lineHeight),
    inner: { patches: [{ other: { video: { semantic } } }] },
  });
}

function _motion(
  motion: Record<string, unknown>,
  extra: Record<string, unknown> = {},
  lineHeight = 1.5,
) {
  return _patch({ ...extra, motion }, "inter", lineHeight);
}

function _assertUnsupported(
  report: TextFitReport,
  field: string,
  slotIds: readonly string[],
): void {
  slotIds.forEach((slotId) => {
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === slotId &&
          issue.reason === "unsupported-geometry" &&
          issue.field === field
        );
      }),
      `${slotId}:${field}:${JSON.stringify(report.issues)}`,
    );
  });
}

function _assertRejected(
  input: unknown,
  source: ReturnType<typeof _patch>,
  frame: number,
  pattern: RegExp,
  slotIds: readonly string[],
  reason: string,
): void {
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, false);
  slotIds.forEach((slotId) => {
    assert.ok(
      report.issues.some((issue) => {
        return issue.slotId === slotId && issue.reason === reason;
      }),
      `${slotId}:${reason}:${JSON.stringify(report.issues)}`,
    );
  });
  assert.throws(() => {
    return fixtures.render(preset, input, source, frame);
  }, pattern);
}

function _assertAdmitted(
  input: unknown,
  source: ReturnType<typeof _patch>,
  frame: number,
): void {
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, source, frame);
  });
}

function _group(index: number, count: number, retainedId: string | null) {
  return {
    id: `g${index}`,
    label: `Group ${index}`,
    records: Array.from({ length: count }, (_unused, recordIndex) => {
      return {
        id: `G${index}R${recordIndex}`,
        label: `Item ${recordIndex}`,
        comparisonValue: `CODE-${index}`,
      };
    }),
    retainedId,
  };
}

function _easeIn(tempo: number) {
  return _motion({
    tempo,
    easingProfile: "authored",
    entrance: { easing: [0.8, 0, 1, 1] },
  });
}

function _pair(groups: Array<ReturnType<typeof _group>>, alternatives: string) {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    finalView: "comparison-pair" as const,
    groups,
    labels: { ...base.labels, alternatives },
  };
}

test("duplicate review stack rejects entrance easing outside unit interval while admitting valid tempo bounds", () => {
  const stackInput = stockContracts[preset].defaultInput;
  const pairInput = stockContracts[preset].fixtures[3].input;
  const overshoot = fixtures.report(
    preset,
    stackInput,
    _patch({
      motion: {
        easingProfile: "authored",
        entrance: { easing: [0.3, 2, 0.6, 2] },
      },
    }),
  );
  assert.equal(overshoot.ok, false);
  _assertUnsupported(overshoot, "motion.entrance.easing", [
    "groups.0.records.0.comparisonValue",
    "groups.0.alternatives",
  ]);
  const undershoot = fixtures.report(
    preset,
    pairInput,
    _patch({
      motion: {
        easingProfile: "snappy",
        easingProfiles: { snappy: [0.3, -1, 0.7, 1] },
      },
    }),
  );
  _assertUnsupported(undershoot, "motion.easingProfiles.snappy", [
    "comparisonFieldLabel",
    "groups.0.records.1.role",
  ]);
  [0.8, 1.5].forEach((tempo) => {
    const valid = _patch({ motion: { tempo } });
    assert.equal(fixtures.report(preset, stackInput, valid).ok, true);
    assert.equal(fixtures.report(preset, pairInput, valid).ok, true);
  });
});

test("duplicate review stack attributes rough box and rough shape accurately while preserving Classic admission", () => {
  const stackInput = stockContracts[preset].defaultInput;
  const pairInput = stockContracts[preset].fixtures[3].input;
  const rough = { roughness: 2, bowing: 2, seed: 1, randomness: 1 };
  const roughBox = fixtures.report(
    preset,
    stackInput,
    _patch({ sketch: { box: rough } }),
  );
  _assertUnsupported(roughBox, "sketch.box", [
    "groups.0.records.0.comparisonValue",
    "groups.0.alternatives",
  ]);
  assert.equal(
    roughBox.issues.some((issue) => {
      return (
        issue.slotId === "title" || issue.slotId === "comparisonFieldLabel"
      );
    }),
    false,
  );
  const roughShape = fixtures.report(
    preset,
    pairInput,
    _patch({ sketch: { shape: rough } }),
  );
  _assertUnsupported(roughShape, "sketch.shape", [
    "comparisonFieldLabel",
    "groups.0.label",
    "groups.0.records.0.role",
  ]);
  assert.equal(
    roughShape.issues.some(
      propEq("slotId", "groups.0.records.0.comparisonValue"),
    ),
    false,
  );
  const classicExtreme = _patch(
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
  _assertAdmitted(pairInput, classicExtreme, 85);
});

test("duplicate review stack catches mid-fold role collisions at frame 91 and alternatives occlusion at frame 100 under tempo 0.8", () => {
  const base = stockContracts[preset].defaultInput;
  const pairThree = {
    ...base,
    title: "Review",
    comparisonFieldLabel: "Code",
    finalView: "comparison-pair" as const,
    groups: [_group(0, 3, "G0R0"), _group(1, 3, "G1R0")],
    labels: { ...base.labels, alternatives: longAlt },
  };
  const linearFor = (tempo: number) => {
    return _motion(
      { tempo, easingProfile: "authored", entrance: { easing: [0, 0, 1, 1] } },
      { text: { graphic: { data: { letterSpacing: 0.4, weight: "700" } } } },
      1.6,
    );
  };
  _assertRejected(
    pairThree,
    linearFor(0.8),
    91,
    /groups\.[01]\.records\.2\.role/,
    ["groups.1.records.2.role", "groups.0.records.2.role"],
    "height-overflow",
  );
  _assertAdmitted(pairThree, linearFor(1.5), 91);

  const stackThree = {
    ...base,
    finalView: "offset-stack" as const,
    groups: [_group(0, 3, "G0R0")],
  };
  _assertRejected(
    stackThree,
    _easeIn(0.8),
    100,
    /groups\.0\.alternatives/,
    ["groups.0.alternatives"],
    "height-overflow",
  );
  _assertAdmitted(stackThree, _easeIn(1.5), 100);
});

test("duplicate review stack catches same-group and cross-group mid-fold neighbor card collisions on pair roles at frame 91", () => {
  const smoothSingle = _pair([_group(0, 3, "G0R2")], longAlt);
  const smoothSlow = _motion({ tempo: 0.8, easingProfile: "smooth" });
  const linearOne = _motion({
    tempo: 1.0,
    easingProfile: "authored",
    entrance: { easing: [0, 0, 1, 1] },
  });
  [smoothSlow, linearOne].forEach((source) => {
    _assertRejected(
      smoothSingle,
      source,
      91,
      /groups\.0\.records\.[01]\.role/,
      ["groups.0.records.0.role", "groups.0.records.1.role"],
      "word-overflow",
    );
  });
  _assertAdmitted(_pair([_group(0, 3, "G0R2")], "Alt"), smoothSlow, 91);
  _assertAdmitted(
    smoothSingle,
    _motion({ tempo: 1.5, easingProfile: "smooth" }),
    91,
  );
  _assertRejected(
    _pair([_group(0, 2, "G0R1")], "Alternative option"),
    _easeIn(0.8),
    91,
    /groups\.0\.records\.0\.role/,
    ["groups.0.records.0.role"],
    "word-overflow",
  );
  const crossGroup = _pair([_group(0, 2, null), _group(1, 2, "G1R1")], "Alt");
  _assertRejected(
    crossGroup,
    _easeIn(0.8),
    91,
    /groups\.1\.records\.0\.role/,
    ["groups.1.records.0.role"],
    "height-overflow",
  );
  _assertAdmitted(crossGroup, _easeIn(1.5), 91);
});
