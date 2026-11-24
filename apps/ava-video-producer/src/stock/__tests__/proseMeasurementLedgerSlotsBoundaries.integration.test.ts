/** Prose Measurement Ledger face, legacy-role, underline, and card checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { MeasuredSentenceFixtures as fixtures } from "./MeasuredSentenceFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "prose-measurement-ledger";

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
  field?: string,
): boolean {
  return report.issues.some((issue) => {
    return (
      issue.slotId === slotId &&
      issue.reason === reason &&
      (field === undefined || issue.field === field)
    );
  });
}

test("prose measurement ledger admits JetBrains Mono and rejects Figtree on the same sentence boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    fragments: base.fragments.map((fragment, index) => {
      if (index === 2) {
        return { ...fragment, text: "0 ", contentStart: 0, contentEnd: 1 };
      }
      return {
        ...fragment,
        text: `${"W".repeat(20)} `,
        contentStart: 0,
        contentEnd: 20,
      };
    }),
  };
  const secondaryPatch = {
    text: {
      graphic: {
        secondary: { weight: "700", letterSpacing: 0.4 },
      },
    },
  };
  const monoSource = _patchSemantic(secondaryPatch, "jetbrainsMono", 1.5);
  const figtreeSource = _patchSemantic(secondaryPatch, "figtreeStudio", 1.5);
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const figtreeReport = fixtures.report(preset, boundaryInput, figtreeSource);
  assert.equal(figtreeReport.ok, false);
  assert.ok(
    _hasIssue(figtreeReport, "sentence", "line-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /sentence/);
});

test("prose measurement ledger preserves large valid legacy role edits in Classic while rejecting the generic counterpart", () => {
  const base = stockContracts[preset].defaultInput;
  const largeRolePatch = {
    text: {
      graphic: {
        secondary: {
          size: 40,
          weight: "700",
          letterSpacing: 0.4,
          stroke: 6,
        },
        data: {
          size: 32,
          weight: "700",
          letterSpacing: 0.4,
          stroke: 4,
        },
      },
    },
  };
  const classicLarge = _patchSemantic(largeRolePatch, "arial", 1.5);
  const classicReport = fixtures.report(preset, base, classicLarge);
  assert.equal(classicReport.ok, true, JSON.stringify(classicReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, base, classicLarge, 150);
  });

  const genericLarge = _patchSemantic(largeRolePatch, "figtreeStudio", 1.5);
  const genericReport = fixtures.report(preset, base, genericLarge);
  assert.equal(genericReport.ok, false);
  assert.ok(
    _hasIssue(genericReport, "sentence", "height-overflow"),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, base, genericLarge, 150);
  }, /sentence/);
});

test("prose measurement ledger rejects sentence stroke collisions against span underlines only when source spans are shown", () => {
  const base = stockContracts[preset].defaultInput;
  const strokedSecondary = _patchSemantic(
    { text: { graphic: { secondary: { stroke: 6 } } } },
    "figtreeStudio",
    1.5,
  );
  const withSpans = fixtures.report(
    preset,
    { ...base, showSourceSpans: true },
    strokedSecondary,
  );
  assert.equal(withSpans.ok, false);
  assert.ok(
    _hasIssue(withSpans, "sentence", "height-overflow"),
    JSON.stringify(withSpans.issues),
  );
  const withoutSpans = fixtures.report(
    preset,
    { ...base, showSourceSpans: false },
    strokedSecondary,
  );
  assert.equal(withoutSpans.ok, true, JSON.stringify(withoutSpans.issues));
});

test("prose measurement ledger keeps transitive vertical clearance when copy.source is whitespace-only", () => {
  const base = stockContracts[preset].defaultInput;
  const whitespaceSource = {
    ...base,
    copy: {
      ...base.copy,
      context: "W".repeat(34),
      source: " ",
    },
  };
  const wideTallHeading = _patchSemantic(
    { text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } } },
    "inter",
    5.5,
  );
  const report = fixtures.report(preset, whitespaceSource, wideTallHeading);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "copy.context", "height-overflow") &&
      _hasIssue(report, "sentence", "height-overflow"),
    JSON.stringify(report.issues),
  );
});

test("prose measurement ledger enforces rounded observation card corner insets and copy.result frame clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const defaultSlots = fixtures.slots(
    preset,
    base,
    getChartSource("figtreeStudio", 1.5),
  );
  const copyResultSlot = defaultSlots.find((slot) => {
    return slot.slotId === "copy.result";
  });
  assert.ok(copyResultSlot?.availableBounds);
  assert.equal(
    copyResultSlot.availableBounds.y + copyResultSlot.availableBounds.height,
    314.5,
  );

  const roundedSlots = fixtures.slots(
    preset,
    base,
    _patchSemantic({ corner: { scale: 3 } }, "figtreeStudio", 1.5),
  );
  const unroundedSlots = fixtures.slots(
    preset,
    base,
    _patchSemantic({ corner: { scale: 0 } }, "figtreeStudio", 1.5),
  );
  const roundedLabel = roundedSlots.find((slot) => {
    return slot.slotId === "observations.subject.label";
  });
  const unroundedLabel = unroundedSlots.find((slot) => {
    return slot.slotId === "observations.subject.label";
  });
  assert.ok(roundedLabel?.availableBounds && unroundedLabel?.availableBounds);
  assert.ok(roundedLabel.availableBounds.x > unroundedLabel.availableBounds.x);
  assert.ok(
    roundedLabel.availableBounds.width < unroundedLabel.availableBounds.width,
  );
});

test("prose measurement ledger rejects multi-line sentence stroked ink collisions even when source spans are hidden", () => {
  const base = stockContracts[preset].defaultInput;
  const twoLineHidden = {
    ...base,
    showSourceSpans: false,
    fragments: [
      {
        id: "a",
        role: "subject" as const,
        text: `${"g".repeat(20)} `,
        contentStart: 0,
        contentEnd: 20,
      },
      {
        id: "b",
        role: "qualifier" as const,
        text: `${"g".repeat(20)} `,
        contentStart: 0,
        contentEnd: 20,
      },
      {
        id: "c",
        role: "value" as const,
        text: "12 ",
        contentStart: 0,
        contentEnd: 2,
      },
      {
        id: "d",
        role: "unit" as const,
        text: `${"g".repeat(20)} `,
        contentStart: 0,
        contentEnd: 20,
      },
      {
        id: "e",
        role: "metric" as const,
        text: `${"W".repeat(20)} `,
        contentStart: 0,
        contentEnd: 20,
      },
      {
        id: "f",
        role: "period" as const,
        text: "W".repeat(10),
        contentStart: 0,
        contentEnd: 10,
      },
    ],
  };
  const heavyStroke = _patchSemantic(
    { text: { graphic: { secondary: { stroke: 12 } } } },
    "figtreeStudio",
    1.5,
  );
  const collidingReport = fixtures.report(preset, twoLineHidden, heavyStroke);
  assert.equal(collidingReport.ok, false);
  assert.ok(
    _hasIssue(collidingReport, "sentence", "height-overflow"),
    JSON.stringify(collidingReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, twoLineHidden, heavyStroke, 150);
  }, /sentence/);

  const singleLineHidden = { ...base, showSourceSpans: false };
  assert.equal(fixtures.report(preset, singleLineHidden, heavyStroke).ok, true);
  const safeTwoLine = _patchSemantic(
    { text: { graphic: { secondary: { stroke: 4 } } } },
    "figtreeStudio",
    1.5,
  );
  assert.equal(fixtures.report(preset, twoLineHidden, safeTwoLine).ok, true);
});
