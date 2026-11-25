/** Duplicate Review Stack face, corner, bracket, and clearance checks. */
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

function _getBounds(
  input: unknown,
  source: ReturnType<typeof _patchSemantic>,
  slotId: string,
) {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("duplicate review stack admits JetBrains Mono and rejects Figtree on the same literal comparison value boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    finalView: "comparison-pair" as const,
    groups: [
      {
        ...base.groups[0],
        records: [
          { ...base.groups[0].records[0], comparisonValue: "W".repeat(22) },
          base.groups[0].records[1],
        ],
      },
      base.groups[1],
    ],
  };
  const dataSizePatch = {
    text: { graphic: { data: { size: 15, weight: "700" } } },
  };
  const monoSource = _patchSemantic(dataSizePatch, "jetbrainsMono");
  const figtreeSource = _patchSemantic(dataSizePatch, "figtreeStudio");
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const figtreeReport = fixtures.report(preset, boundaryInput, figtreeSource);
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    _hasIssue(
      figtreeReport,
      "groups.0.records.0.comparisonValue",
      "word-overflow",
    ),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /groups\.0\.records\.0\.comparisonValue/);
});

test("duplicate review stack applies additive rounded-corner insets on candidate cards", () => {
  const base = stockContracts[preset].defaultInput;
  const rounded = _patchSemantic({ corner: { scale: 3 } }, "inter");
  const square = _patchSemantic({ corner: { scale: 0 } }, "inter");
  const roundedLabel = _getBounds(base, rounded, "groups.0.records.0.label");
  const squareLabel = _getBounds(base, square, "groups.0.records.0.label");
  assert.ok(roundedLabel.x > squareLabel.x);
  assert.ok(
    roundedLabel.x + roundedLabel.width < squareLabel.x + squareLabel.width,
  );
  const roundedId = _getBounds(base, rounded, "groups.0.records.0.id");
  const squareId = _getBounds(base, square, "groups.0.records.0.id");
  assert.ok(roundedId.x > squareId.x);
  assert.ok(roundedId.x + roundedId.width < squareId.x + squareId.width);
});

test("duplicate review stack enforces group 0 bracket clearance on comparisonFieldLabel and group 1 bracket clearance on pair roles", () => {
  const base = stockContracts[preset].defaultInput;
  const pairInput = { ...base, finalView: "comparison-pair" as const };
  const mediumStroke = _patchSemantic(
    { text: { graphic: { data: { stroke: 12 } } } },
    "inter",
  );
  const pairComparisonBounds = _getBounds(
    pairInput,
    mediumStroke,
    "comparisonFieldLabel",
  );
  const stackComparisonBounds = _getBounds(
    base,
    mediumStroke,
    "comparisonFieldLabel",
  );
  assert.equal(pairComparisonBounds.y + pairComparisonBounds.height, 118.5);
  assert.equal(stackComparisonBounds.y + stackComparisonBounds.height, 126.5);
  const pairComparisonReport = fixtures.report(preset, pairInput, mediumStroke);
  assert.ok(
    _hasIssue(pairComparisonReport, "comparisonFieldLabel", "height-overflow"),
    JSON.stringify(pairComparisonReport.issues),
  );
  const stackComparisonReport = fixtures.report(preset, base, mediumStroke);
  assert.equal(
    _hasIssue(stackComparisonReport, "comparisonFieldLabel", "height-overflow"),
    false,
    JSON.stringify(stackComparisonReport.issues),
  );

  const twoGroupPair = {
    ...stockContracts[preset].fixtures[3].input,
    labels: {
      retained: "WWWWWWWW WWWWWWWWWW WWWWWWWW",
      unresolved: "Review",
      alternatives: "Alt",
    },
  };
  const oneGroupPair = {
    ...twoGroupPair,
    groups: [twoGroupPair.groups[0]],
  };
  const tallRoleLine = _patchSemantic(
    {
      motion: { tempo: 1.5 },
      text: { graphic: { data: { letterSpacing: 0.4, weight: "700" } } },
    },
    "inter",
    2.0,
  );
  const twoGroupRoleBounds = _getBounds(
    twoGroupPair,
    tallRoleLine,
    "groups.0.records.1.role",
  );
  const oneGroupRoleBounds = _getBounds(
    oneGroupPair,
    tallRoleLine,
    "groups.0.records.1.role",
  );
  assert.equal(twoGroupRoleBounds.y + twoGroupRoleBounds.height, 358.5);
  assert.equal(oneGroupRoleBounds.y + oneGroupRoleBounds.height, 600);
  const twoGroupReport = fixtures.report(preset, twoGroupPair, tallRoleLine);
  assert.ok(
    _hasIssue(twoGroupReport, "groups.0.records.1.role", "height-overflow"),
    JSON.stringify(twoGroupReport.issues),
  );
  const oneGroupReport = fixtures.report(preset, oneGroupPair, tallRoleLine);
  assert.equal(
    _hasIssue(oneGroupReport, "groups.0.records.1.role", "height-overflow"),
    false,
    JSON.stringify(oneGroupReport.issues),
  );
});

test("duplicate review stack keeps transitive card clearance across empty comparisonValue and stacked alternative tab occlusion bounds", () => {
  const base = stockContracts[preset].defaultInput;
  const emptyMiddleInput = {
    ...base,
    groups: [
      {
        ...base.groups[0],
        records: [
          { id: "\u00C5", label: "Paper stock", comparisonValue: "" },
          base.groups[0].records[1],
        ],
        retainedId: "\u00C5",
      },
      base.groups[1],
    ],
  };
  const tallData = _patchSemantic(
    { text: { graphic: { data: { size: 48 } } } },
    "inter",
  );
  const emptyMiddleBounds = _getBounds(
    emptyMiddleInput,
    tallData,
    "groups.0.records.0.label",
  );
  const blankIdInput = {
    ...emptyMiddleInput,
    groups: [
      {
        ...emptyMiddleInput.groups[0],
        records: [
          { id: "", label: "Paper stock", comparisonValue: "" },
          emptyMiddleInput.groups[0].records[1],
        ],
        retainedId: "",
      },
      emptyMiddleInput.groups[1],
    ],
  };
  const blankIdBounds = _getBounds(
    blankIdInput,
    tallData,
    "groups.0.records.0.label",
  );
  assert.ok(
    emptyMiddleBounds.y + emptyMiddleBounds.height <
      blankIdBounds.y + blankIdBounds.height,
  );

  const blankAltBase = {
    ...base,
    groups: [
      {
        ...base.groups[0],
        records: [
          base.groups[0].records[0],
          { id: "A2", label: "", comparisonValue: "" },
        ],
      },
      base.groups[1],
    ],
  };
  const stackedAltBounds = _getBounds(
    blankAltBase,
    _patchSemantic({}, "inter"),
    "groups.0.records.1.id",
  );
  const unresolvedAltBounds = _getBounds(
    {
      ...blankAltBase,
      groups: [
        { ...blankAltBase.groups[0], retainedId: null },
        blankAltBase.groups[1],
      ],
    },
    _patchSemantic({}, "inter"),
    "groups.0.records.1.id",
  );
  assert.equal(stackedAltBounds.y, 228 + 84.5);
  assert.equal(unresolvedAltBounds.y, 324 + 0.5);
});
