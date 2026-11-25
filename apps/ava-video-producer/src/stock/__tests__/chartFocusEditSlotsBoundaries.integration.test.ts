/** Chart Focus Edit face, axis, before-guide, and transitive bounds checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { NormalizationFocusLeaseSpliceFixtures as fixtures } from "./NormalizationFocusLeaseSpliceFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
} from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "chart-focus-edit";

function _patchSemantic(
  semantic: Record<string, unknown>,
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: fixtures.theme(font, lineHeight),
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
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = fixtures.slots(preset, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

test("chart focus edit admits Figtree and rejects Inter on the same category value boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    axisMaximum: 10000,
    categories: [
      { id: "paper", label: "Paper", value: 9999.888888 },
      { id: "ink", label: "Ink", value: 7000 },
    ],
  };
  const valuePatch = {
    text: { graphic: { value: { size: 22, weight: 700 } } },
  };
  const figtreeSource = _patchSemantic(valuePatch, "figtreeStudio");
  const interSource = _patchSemantic(valuePatch, "inter");
  const figtreeReport = fixtures.report(preset, boundaryInput, figtreeSource);
  assert.equal(figtreeReport.ok, true, JSON.stringify(figtreeReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "categories.0.value", "word-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /categories\.0\.value/);
});

test("chart focus edit enforces axis hairline clearance on category labels, values, and scale endpoints", () => {
  const base = stockContracts[preset].defaultInput;
  const thinAxis = _patchSemantic(
    { stroke: { hairline: 1, scale: 1 } },
    "inter",
  );
  const thickAxis = _patchSemantic(
    { stroke: { hairline: 12, scale: 3 } },
    "inter",
  );
  assert.equal(fixtures.report(preset, base, thinAxis).ok, true);

  const thinLabel = _getBounds(base, thinAxis, "categories.0.label");
  const thickLabel = _getBounds(base, thickAxis, "categories.0.label");
  assert.ok(
    thickLabel.x + thickLabel.width < thinLabel.x + thinLabel.width,
    "thick left axis shrinks direct-label right bound",
  );

  const thinValue = _getBounds(base, thinAxis, "categories.0.value");
  const thickValue = _getBounds(base, thickAxis, "categories.0.value");
  assert.ok(
    thickValue.x > thinValue.x,
    "thick right axis pushes category value left bound",
  );

  const thinScale = _getBounds(base, thinAxis, "scale.min");
  const thickScale = _getBounds(base, thickAxis, "scale.min");
  assert.ok(
    thickScale.y > thinScale.y,
    "thick bottom axis pushes scale endpoint top bound",
  );
});

test("chart focus edit enforces before-guide clearance, transitive empty label skip, and legacy neighbors", () => {
  const base = stockContracts[preset].defaultInput;
  const wrappedInput = {
    ...base,
    categories: [
      { id: "paper", label: "WWWWWWWWWWWWWWWWWW", value: 4 },
      { id: "ink", label: "Ink", value: 7 },
    ],
    showBeforeGuide: false,
  };
  const source = fixtures.theme("inter");
  assert.equal(
    fixtures.report(preset, wrappedInput, source).ok,
    true,
    "passing control without before guide",
  );

  const withGuideReport = fixtures.report(
    preset,
    { ...wrappedInput, showBeforeGuide: true },
    source,
  );
  assert.equal(withGuideReport.ok, false);
  assert.ok(
    _hasIssue(withGuideReport, "categories.0.label", "height-overflow"),
    JSON.stringify(withGuideReport.issues),
  );

  const gapInput = {
    ...base,
    categories: [
      { id: "c0", label: "Paper", value: 4 },
      { id: "c1", label: "", value: 5 },
      { id: "c2", label: "Labels", value: 7 },
    ],
    focusId: "c2",
  };
  const withFirst = _getBounds(gapInput, source, "categories.2.label");
  const withoutFirst = _getBounds(
    {
      ...gapInput,
      categories: [
        { id: "c0", label: "", value: 4 },
        { id: "c1", label: "", value: 5 },
        { id: "c2", label: "Labels", value: 7 },
      ],
    },
    source,
    "categories.2.label",
  );
  assert.ok(
    withFirst.y > withoutFirst.y,
    "category label clears ancestor transitively across empty intermediate label",
  );

  const mixedLegacyReport = fixtures.report(
    preset,
    base,
    getChartSource("figtreeStudio"),
  );
  assert.equal(mixedLegacyReport.ok, false);
  assert.ok(
    _hasIssue(mixedLegacyReport, "unitLabel", "unsupported-geometry"),
    JSON.stringify(mixedLegacyReport.issues),
  );
});
