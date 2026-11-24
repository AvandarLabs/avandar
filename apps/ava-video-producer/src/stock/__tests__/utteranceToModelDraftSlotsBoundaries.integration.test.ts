/** Utterance To Model Draft face, legacy-role, underline, and socket checks. */
import assert from "node:assert/strict";
import test from "node:test";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { MeasuredSentenceFixtures as fixtures } from "./MeasuredSentenceFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "utterance-to-model-draft";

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

test("utterance to model draft admits JetBrains Mono and rejects Inter on the same socket label boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const label = `${"W".repeat(12)} ${"W".repeat(10)}g`;
  const boundaryInput = {
    ...base,
    sentenceParts: [
      { id: "tool", text: label },
      ...base.sentenceParts.slice(1),
    ],
    draft: {
      ...base.draft,
      entities: [{ ...base.draft.entities[0], label }, base.draft.entities[1]],
    },
  };
  const dataPatch = {
    text: {
      graphic: {
        data: { weight: "700", letterSpacing: 0.4 },
      },
    },
  };
  const monoSource = _patchSemantic(dataPatch, "jetbrainsMono", 1.5);
  const interSource = _patchSemantic(dataPatch, "inter", 1.5);
  const monoReport = fixtures.report(preset, boundaryInput, monoSource);
  assert.equal(monoReport.ok, true, JSON.stringify(monoReport.issues));
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "draft.entities.0.label", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  }, /draft\.entities\.0\.label/);
});

test("utterance to model draft preserves large valid legacy role edits in Classic while rejecting the generic counterpart", () => {
  const base = stockContracts[preset].defaultInput;
  const newlineInput = {
    ...base,
    sentenceParts: [
      { id: "tool", text: "A\ntool" },
      ...base.sentenceParts.slice(1),
    ],
  };
  const largeRolePatch = {
    text: {
      graphic: {
        data: { size: 40, weight: "700", letterSpacing: 0.4, stroke: 10 },
      },
    },
  };
  const classicLarge = _patchSemantic(largeRolePatch, "arial", 1.5);
  assert.equal(
    fixtures.report(preset, newlineInput, classicLarge).ok,
    true,
    "Classic unbounded raw sentence part must retain historical admission",
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, newlineInput, classicLarge, 150);
  });

  const genericLarge = _patchSemantic(largeRolePatch, "figtreeStudio", 1.5);
  const genericReport = fixtures.report(preset, base, genericLarge);
  assert.equal(genericReport.ok, false);
  assert.ok(
    _hasIssue(genericReport, "sentenceParts.1", "height-overflow"),
    JSON.stringify(genericReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, base, genericLarge, 150);
  }, /sentenceParts\.1/);
});

test("utterance to model draft rejects mapped sentence underline collisions and keeps transitive heading clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const thickUnderline = _patchSemantic(
    { stroke: { default: 12, scale: 1 } },
    "figtreeStudio",
    1.5,
  );
  const underlineReport = fixtures.report(preset, base, thickUnderline);
  assert.equal(underlineReport.ok, false);
  assert.ok(
    _hasIssue(underlineReport, "sentenceParts.1", "height-overflow"),
    JSON.stringify(underlineReport.issues),
  );

  const whitespaceExample = {
    ...base,
    copy: { ...base.copy, source: "W".repeat(48), example: " " },
  };
  const transitiveReport = fixtures.report(
    preset,
    whitespaceExample,
    _patchSemantic(
      { text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } } },
      "inter",
      4.5,
    ),
  );
  assert.equal(transitiveReport.ok, false);
  assert.ok(
    _hasIssue(transitiveReport, "copy.source", "height-overflow") &&
      _hasIssue(transitiveReport, "sentenceParts.0", "height-overflow"),
    JSON.stringify(transitiveReport.issues),
  );
});

test("utterance to model draft enforces rounded socket corner insets and conditional acceptance checkmark bounds", () => {
  const base = stockContracts[preset].defaultInput;
  const roundedSlots = fixtures.slots(
    preset,
    base,
    _patchSemantic({ corner: { cell: 24, scale: 3 } }, "figtreeStudio", 1.5),
  );
  const flatSlots = fixtures.slots(
    preset,
    base,
    _patchSemantic({ corner: { cell: 0, scale: 1 } }, "figtreeStudio", 1.5),
  );
  const roundedRole = roundedSlots.find((slot) => {
    return slot.slotId === "draft.entities.0.role";
  });
  const flatRole = flatSlots.find((slot) => {
    return slot.slotId === "draft.entities.0.role";
  });
  assert.ok(roundedRole?.availableBounds && flatRole?.availableBounds);
  assert.ok(roundedRole.availableBounds.x > flatRole.availableBounds.x);
  assert.ok(roundedRole.availableBounds.width < flatRole.availableBounds.width);

  const thickCheckSource = _patchSemantic(
    { stroke: { emphasis: 12, scale: 3 } },
    "figtreeStudio",
    1.5,
  );
  const acceptedSlots = fixtures.slots(
    preset,
    { ...base, review: { ...base.review, outcome: "accept" as const } },
    thickCheckSource,
  );
  const pendingSlots = fixtures.slots(preset, base, thickCheckSource);
  const acceptedStatus = acceptedSlots.find((slot) => {
    return slot.slotId === "review.status";
  });
  const pendingStatus = pendingSlots.find((slot) => {
    return slot.slotId === "review.status";
  });
  assert.equal(acceptedStatus?.availableBounds?.width, 857);
  assert.equal(pendingStatus?.availableBounds?.width, 960);
});

test("utterance to model draft rejects copy.source clipping under opaque source backing when copy.example is whitespace", () => {
  const base = stockContracts[preset].defaultInput;
  const input = {
    ...base,
    copy: {
      ...base.copy,
      source: `${"W".repeat(45)}ggg`,
      example: " ",
    },
  };
  const source = _patchSemantic(
    { text: { graphic: { data: { letterSpacing: 0.4 } } } },
    "figtreeStudio",
    3.0,
  );
  const report = fixtures.report(preset, input, source);
  assert.equal(report.ok, false);
  assert.ok(
    _hasIssue(report, "copy.source", "height-overflow"),
    JSON.stringify(report.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, input, source, 150);
  }, /copy\.source/);
});

test("utterance to model draft rejects review.note collisions with the acceptance checkmark only when accepted", () => {
  const base = stockContracts[preset].defaultInput;
  const defaultStrokeInput = {
    ...base,
    review: {
      outcome: "accept" as const,
      reviewerLabel: "Owner",
      note: `${"W".repeat(14)} ${"W".repeat(24)}gg`,
    },
  };
  const defaultStrokeSource = _patchSemantic(
    { text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } } },
    "figtreeStudio",
    3.0,
  );
  const acceptedDefault = fixtures.report(
    preset,
    defaultStrokeInput,
    defaultStrokeSource,
  );
  assert.equal(acceptedDefault.ok, false);
  assert.ok(
    _hasIssue(acceptedDefault, "review.note", "height-overflow"),
    JSON.stringify(acceptedDefault.issues),
  );
  assert.throws(() => {
    return fixtures.render(
      preset,
      defaultStrokeInput,
      defaultStrokeSource,
      150,
    );
  }, /review\.note/);
  const pendingDefault = fixtures.report(
    preset,
    {
      ...defaultStrokeInput,
      review: { ...defaultStrokeInput.review, outcome: "pending" as const },
    },
    defaultStrokeSource,
  );
  assert.equal(
    _hasIssue(pendingDefault, "review.note", "height-overflow"),
    false,
    JSON.stringify(pendingDefault.issues),
  );

  const thickStrokeInput = {
    ...base,
    review: {
      outcome: "accept" as const,
      reviewerLabel: "Owner",
      note: `${"W".repeat(14)} ${"W".repeat(25)}`,
    },
  };
  const thickStrokeSource = _patchSemantic(
    {
      stroke: { emphasis: 12, scale: 3 },
      text: { graphic: { data: { weight: "700", letterSpacing: 0.4 } } },
    },
    "figtreeStudio",
    1.8,
  );
  const acceptedThick = fixtures.report(
    preset,
    thickStrokeInput,
    thickStrokeSource,
  );
  assert.equal(acceptedThick.ok, false);
  assert.ok(
    _hasIssue(acceptedThick, "review.note", "height-overflow"),
    JSON.stringify(acceptedThick.issues),
  );
  const pendingThick = fixtures.report(
    preset,
    {
      ...thickStrokeInput,
      review: { ...thickStrokeInput.review, outcome: "pending" as const },
    },
    thickStrokeSource,
  );
  assert.equal(pendingThick.ok, true, JSON.stringify(pendingThick.issues));
});
