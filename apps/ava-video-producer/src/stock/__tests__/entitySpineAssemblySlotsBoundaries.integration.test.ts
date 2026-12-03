/** Entity Spine Assembly face, corner, slide-in, and 2D clearance checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { ReviewSpineSubscriptionFixtures as fixtures } from "./ReviewSpineSubscriptionFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "entity-spine-assembly";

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

test("entity spine assembly admits JetBrains Mono and rejects Figtree on the same literal entity ID boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    entities: [
      { id: "W".repeat(10), label: "A" },
      { id: "b", label: "B" },
    ],
    observations: [{ id: "o1", entityId: "b", value: 2 }],
    showSourceRows: false,
  };
  const dataSizePatch = {
    text: { graphic: { data: { size: 46, weight: "700" } } },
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
    _hasIssue(figtreeReport, "entities.0.id", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /entities\.0\.id/);
});

test("entity spine assembly rejects entities.3.id start-pose viewBox escape while admitting the same ID on entities.2.id", () => {
  const base = stockContracts[preset].defaultInput;
  const fourEntityInput = {
    ...base,
    entities: [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
      { id: "c", label: "C" },
      { id: "W".repeat(10), label: "D" },
    ],
    observations: [{ id: "o1", entityId: "a", value: 1 }],
    showSourceRows: false,
  };
  const thirdEntityControl = {
    ...fourEntityInput,
    entities: [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
      { id: "W".repeat(10), label: "C" },
      { id: "d", label: "D" },
    ],
  };
  const source = _patchSemantic(
    { text: { graphic: { data: { size: 40, weight: "700" } } } },
    "inter",
  );
  const report = fixtures.report(preset, fourEntityInput, source);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "entities.3.id", "word-overflow"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, fourEntityInput, source, 0);
  }, /entities\.3\.id/);

  const controlReport = fixtures.report(preset, thirdEntityControl, source);
  assert.equal(controlReport.ok, true, JSON.stringify(controlReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, thirdEntityControl, source, 0);
  });
});

test("entity spine assembly applies additive rounded-corner insets on observation cards, spine rows, and contribution chips", () => {
  const base = stockContracts[preset].defaultInput;
  const rounded = _patchSemantic({ corner: { chip: 18, scale: 3 } }, "inter");
  const square = _patchSemantic({ corner: { chip: 18, scale: 0 } }, "inter");
  ["observations.0.id", "entities.0.id", "contributions.0.value"].forEach(
    (slotId) => {
      const r = _getBounds(base, rounded, slotId);
      const s = _getBounds(base, square, slotId);
      assert.ok(r.x > s.x, `${slotId}: left inset`);
      assert.ok(r.x + r.width < s.x + s.width, `${slotId}: right inset`);
    },
  );
  const roundedLabel = _getBounds(base, rounded, "entities.0.label");
  const squareLabel = _getBounds(base, square, "entities.0.label");
  assert.ok(roundedLabel.x > squareLabel.x, "entities.0.label: left inset");
  const roundedResult = _getBounds(base, rounded, "entities.0.result");
  const squareResult = _getBounds(base, square, "entities.0.result");
  assert.ok(
    roundedResult.x + roundedResult.width < squareResult.x + squareResult.width,
    "entities.0.result: right inset",
  );
});

test("entity spine assembly reserves missing-label slide-in width and narrows sum travel corridors between rows", () => {
  const base = stockContracts[preset].defaultInput;
  const source = _patchSemantic({ corner: { scale: 0 } }, "inter");
  const missingResult = _getBounds(base, source, "entities.2.result");
  const numericResult = _getBounds(base, source, "entities.0.result");
  assert.equal(
    numericResult.x +
      numericResult.width -
      (missingResult.x + missingResult.width),
    30,
  );

  const wideMissingInput = {
    ...base,
    field: { ...base.field, missingLabel: "WWWWWWWWWWWW" },
  };
  const wideTheme = _patchSemantic(
    { text: { graphic: { data: { letterSpacing: 0.25 } } } },
    "figtreeStudio",
  );
  const missingFail = fixtures.report(preset, wideMissingInput, wideTheme);
  assert.ok(
    _hasIssue(missingFail, "entities.2.result", "word-overflow"),
    JSON.stringify(missingFail.issues),
  );
  const populatedControl = {
    ...wideMissingInput,
    observations: [
      ...wideMissingInput.observations,
      { id: "o4", entityId: "c", value: 1 },
    ],
  };
  const controlReport = fixtures.report(preset, populatedControl, wideTheme);
  assert.equal(
    _hasIssue(controlReport, "entities.2.result", "word-overflow"),
    false,
    JSON.stringify(controlReport.issues),
  );

  const sumBetweenRows = _getBounds(base, source, "sums.0.value");
  const twoEntityInput = {
    ...base,
    entities: base.entities.slice(0, 2),
    observations: [{ id: "o3", entityId: "b", value: 4 }],
  };
  const sumLastRow = _getBounds(twoEntityInput, source, "sums.1.value");
  assert.equal(sumBetweenRows.y + sumBetweenRows.height, 138 + 3.5);
  assert.ok(sumLastRow.y + sumLastRow.height > 238 + 3.5);
});

test("entity spine assembly enforces 2D horizontal-overlap clearance between copy.before and field.label and start-pose chip column", () => {
  const base = stockContracts[preset].defaultInput;
  const source = _patchSemantic({}, "inter");
  const shortBefore = _getBounds(base, source, "copy.before");
  assert.equal(shortBefore.y + shortBefore.height, 103.5);

  const minimum = stockContracts[preset].fixtures[1].input;
  const hiddenRowsBefore = _getBounds(minimum, source, "copy.before");
  const hiddenRowsContext = _getBounds(minimum, source, "copy.context");
  assert.equal(hiddenRowsBefore.y + hiddenRowsBefore.height, 139.5);
  assert.equal(hiddenRowsContext.y, 158.5);

  const wideBeforeInput = {
    ...base,
    copy: { ...base.copy, before: "W".repeat(38) },
  };
  const wideBefore = _getBounds(wideBeforeInput, source, "copy.before");
  assert.ok(wideBefore.y + wideBefore.height < 62);
});
