/** Filter Subscription Scope face, corner, cross, mask, envelope checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ReviewSpineSubscriptionFixtures as fixtures } from "./ReviewSpineSubscriptionFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "filter-subscription-scope";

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

test("filter subscription scope admits JetBrains Mono and rejects Figtree on the same literal socket category boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const wideCategory = "W".repeat(16);
  const boundaryInput = {
    ...base,
    records: [
      { id: "a", category: wideCategory, value: 2 },
      { id: "b", category: "East", value: 5 },
      { id: "c", category: wideCategory, value: 3 },
    ],
    selectedCategory: wideCategory,
  };
  const dataSizePatch = {
    text: { graphic: { data: { size: 17, weight: "700" } } },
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
    _hasIssue(figtreeReport, "selectedCategory", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /selectedCategory/);
});

test("filter subscription scope applies additive rounded-corner insets on the filter socket and view cards", () => {
  const base = stockContracts[preset].defaultInput;
  const rounded = _patchSemantic(
    { corner: { cell: 12, card: 24, scale: 3 } },
    "inter",
  );
  const square = _patchSemantic(
    { corner: { cell: 12, card: 24, scale: 0 } },
    "inter",
  );
  ["selectedCategory", "views.0.label"].forEach((slotId) => {
    const r = _getBounds(base, rounded, slotId);
    const s = _getBounds(base, square, slotId);
    assert.ok(r.x > s.x, `${slotId}: left inset`);
    assert.ok(r.x + r.width < s.x + s.width, `${slotId}: right inset`);
  });
});

test("filter subscription scope enforces 45-degree unsubscribed cross bounds on metric.valueLabel and mask bounds on view headings", () => {
  const base = stockContracts[preset].defaultInput;
  const source = _patchSemantic({}, "inter");
  const shortMetric = _getBounds(
    { ...base, metric: { ...base.metric, valueLabel: "Items" } },
    source,
    "metric.valueLabel",
  );
  const wideMetric = _getBounds(
    { ...base, metric: { ...base.metric, valueLabel: "W".repeat(22) } },
    source,
    "metric.valueLabel",
  );
  assert.equal(shortMetric.y + shortMetric.height, 135.5);
  assert.equal(wideMetric.y + wideMetric.height, 125 - 0.5 / Math.SQRT2);

  const row0ExcludedInput = { ...base, selectedCategory: "East" };
  const subscribedLabel = _getBounds(
    row0ExcludedInput,
    source,
    "views.0.label",
  );
  const unsubscribedLabel = _getBounds(
    row0ExcludedInput,
    source,
    "views.2.label",
  );
  assert.equal(subscribedLabel.y + subscribedLabel.height, 204.5);
  assert.ok(unsubscribedLabel.y + unsubscribedLabel.height > 204.5);
});

test("filter subscription scope validates frame-invariant pre-exclusion total envelopes on subscribed views", () => {
  const base = stockContracts[preset].defaultInput;
  const valueUnit = `${"W".repeat(13)} ${"W".repeat(6)}`;
  const envelopeInput = {
    ...base,
    records: [
      { id: "a", category: "West", value: 1 },
      { id: "b", category: "East", value: 100 },
      { id: "c", category: "East", value: 100 },
    ],
    selectedCategory: "West",
    metric: {
      ...base.metric,
      valueUnit,
      countUnit: "records",
    },
  };
  const tightTheme = _patchSemantic(
    { text: { graphic: { data: { letterSpacing: 0.4 } } } },
    "figtreeStudio",
    2.4,
  );
  const subscribedSlot = fixtures
    .slots(preset, envelopeInput, tightTheme)
    .find((slot) => {
      return slot.slotId === "views.0.totalValue";
    });
  assert.deepEqual(subscribedSlot?.envelopeTexts, [
    `201 ${valueUnit}`,
    `1 ${valueUnit}`,
  ]);
  const unsubscribedSlot = fixtures
    .slots(preset, envelopeInput, tightTheme)
    .find((slot) => {
      return slot.slotId === "views.2.totalValue";
    });
  assert.equal(unsubscribedSlot?.envelopeTexts, undefined);

  const report = fixtures.report(preset, envelopeInput, tightTheme);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "views.0.totalValue", "height-overflow"),
    JSON.stringify(report.issues),
  );

  const settledOnlyControl = {
    ...envelopeInput,
    records: [
      { id: "a", category: "West", value: 1 },
      { id: "b", category: "East", value: 0 },
      { id: "c", category: "East", value: 0 },
    ],
  };
  const controlReport = fixtures.report(preset, settledOnlyControl, tightTheme);
  assert.equal(
    _hasIssue(controlReport, "views.0.totalValue", "height-overflow"),
    false,
    JSON.stringify(controlReport.issues),
  );
});
