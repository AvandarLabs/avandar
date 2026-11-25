/** Grouped Value Picker face, corner, stroke, and lane boundary checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { PickerZipperDrilldownFixtures as fixtures } from "./PickerZipperDrilldownFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "grouped-value-picker";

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

function _getNumericBase() {
  const base = stockContracts[preset].defaultInput;
  return {
    ...base,
    observations: [
      { id: "a", value: 2 },
      { id: "b", value: 4 },
      { id: "c", value: 4 },
    ],
  };
}

test("grouped value picker admits JetBrains Mono and rejects Figtree on the same literal observation id boundary", () => {
  const base = _getNumericBase();
  const boundaryInput = {
    ...base,
    observations: [
      { id: "WWWWWW", value: 2 },
      { id: "b", value: 4 },
      { id: "c", value: 4 },
    ],
  };
  const dataSizePatch = {
    text: { graphic: { data: { size: 25, weight: 700 } } },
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
    _hasIssue(figtreeReport, "observations.0.id.0", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /observations\.0\.id\.0/);
});

test("grouped value picker applies additive rounded-corner insets on result card, mode bays, and moving copies", () => {
  const base = _getNumericBase();
  const rounded = _patchSemantic(
    { corner: { chip: 12, card: 24, scale: 3 } },
    "inter",
  );
  const square = _patchSemantic(
    { corner: { chip: 12, card: 24, scale: 0 } },
    "inter",
  );
  [
    "derivedResult.label",
    "calculation.modeGroups.0.label",
    "calculation.copies.0",
  ].forEach((slotId) => {
    const roundedBounds = _getBounds(base, rounded, slotId);
    const squareBounds = _getBounds(base, square, slotId);
    assert.ok(roundedBounds.x > squareBounds.x, `${slotId}: left inset`);
    assert.ok(
      roundedBounds.x + roundedBounds.width <
        squareBounds.x + squareBounds.width,
      `${slotId}: right inset`,
    );
  });
});

test("grouped value picker scales tile stroke bounds on tile 0 under first rule and enforces null copy lane clearance", () => {
  const base = _getNumericBase();
  const thickEmphasis = _patchSemantic(
    { stroke: { hairline: 1, emphasis: 12, scale: 3 } },
    "inter",
  );
  const firstInput = {
    ...base,
    rule: "first" as const,
    showCalculation: false,
  };
  const sumInput = { ...base, rule: "sum" as const, showCalculation: false };
  const firstTile0 = _getBounds(
    firstInput,
    thickEmphasis,
    "observations.0.id.0",
  );
  const sumTile0 = _getBounds(sumInput, thickEmphasis, "observations.0.id.0");
  const firstTile1 = _getBounds(
    firstInput,
    thickEmphasis,
    "observations.1.id.0",
  );
  assert.equal(firstTile0.x, 48 + 18);
  assert.equal(sumTile0.x, 48 + 1.5);
  assert.equal(firstTile1.x, 192 + 1.5);
  const firstRuleBounds = _getBounds(firstInput, thickEmphasis, "rule");
  const sumRuleBounds = _getBounds(sumInput, thickEmphasis, "rule");
  assert.equal(firstRuleBounds.y + firstRuleBounds.height, 160 - 18);
  assert.equal(sumRuleBounds.y + sumRuleBounds.height, 160 - 1.5);

  const nullSource = _patchSemantic({}, "inter");
  const nullIncluded = {
    ...stockContracts[preset].defaultInput,
    nullPolicy: "include-in-mode" as const,
  };
  const nullExcluded = {
    ...stockContracts[preset].defaultInput,
    nullPolicy: "exclude-from-mode" as const,
  };
  const includedValue = _getBounds(
    nullIncluded,
    nullSource,
    "observations.3.value",
  );
  const excludedValue = _getBounds(
    nullExcluded,
    nullSource,
    "observations.3.value",
  );
  assert.equal(includedValue.x + includedValue.width, 48 + 3 * 144 + 116.5);
  assert.ok(
    excludedValue.x + excludedValue.width >
      includedValue.x + includedValue.width,
  );
});
