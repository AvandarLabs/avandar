import assert from "node:assert/strict";
import test from "node:test";
/** Field Conflict Choice face, rail, bracket, corner, and clearance checks. */
import { propEq } from "@avandar/utils";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { LockRefreshConflictFixtures as fixtures } from "./LockRefreshConflictFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

const preset = "field-conflict-choice";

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

test("field conflict choice admits JetBrains Mono and rejects Figtree on the same literal candidate value width boundary", () => {
  const base = stockContracts[preset].defaultInput;
  const boundaryInput = {
    ...base,
    fields: [
      {
        ...base.fields[0],
        candidates: [
          { sourceId: "register", value: "W".repeat(26) },
          base.fields[0].candidates[1],
        ],
      },
      base.fields[1],
    ],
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
    _hasIssue(figtreeReport, "fields.0.candidates.0.value", "word-overflow"),
    JSON.stringify(figtreeReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, figtreeSource, 150);
  }, /fields\.0\.candidates\.0\.value/);
});

test("field conflict choice enforces sliding-rail emphasis stroke on both field label and chosen candidate heading", () => {
  const base = stockContracts[preset].defaultInput;
  const thickRail = _patchSemantic({ stroke: { emphasis: 12, scale: 3 } });
  const railReport = fixtures.report(preset, base, thickRail);
  assert.equal(railReport.ok, false);
  assert.ok(
    _hasIssue(railReport, "fields.0.label", "height-overflow") &&
      _hasIssue(railReport, "fields.0.candidates.0.heading", "height-overflow"),
    JSON.stringify(railReport.issues),
  );

  const bracketInput = {
    ...base,
    decisionStyle: "selection-bracket" as const,
  };
  const bracketReport = fixtures.report(preset, bracketInput, thickRail);
  assert.equal(bracketReport.ok, true, JSON.stringify(bracketReport.issues));
  const bracketStatusBounds = _getBounds(
    bracketInput,
    _patchSemantic({ text: { graphic: { data: { stroke: 12 } } } }),
    "fields.0.status",
  );
  assert.equal(bracketStatusBounds.x, 46.5);
});

test("field conflict choice applies additive rounded-corner insets on candidate cards", () => {
  const base = stockContracts[preset].defaultInput;
  const rounded = _patchSemantic({ corner: { scale: 3 } }, "inter");
  const square = _patchSemantic({ corner: { scale: 0 } }, "inter");
  const roundedHeading = _getBounds(
    base,
    rounded,
    "fields.0.candidates.0.heading",
  );
  const squareHeading = _getBounds(
    base,
    square,
    "fields.0.candidates.0.heading",
  );
  assert.ok(roundedHeading.x > squareHeading.x);
  assert.ok(
    roundedHeading.x + roundedHeading.width <
      squareHeading.x + squareHeading.width,
  );
});

test("field conflict choice keeps transitive candidate vertical clearance across empty source labels and inter-field status clearance", () => {
  const base = stockContracts[preset].defaultInput;
  const emptySourceInput = {
    ...base,
    sources: [
      { id: "register", label: "" },
      { id: "notes", label: "" },
    ],
    fields: [
      {
        ...base.fields[0],
        candidates: [
          { sourceId: "register", value: "\u00C5" },
          { sourceId: "notes", value: "B" },
        ],
      },
      base.fields[1],
    ],
  };
  const tallValue = _patchSemantic(
    { text: { graphic: { data: { size: 48 } } } },
    "inter",
  );
  const candidateReport = fixtures.report(preset, emptySourceInput, tallValue);
  assert.equal(candidateReport.ok, false);
  assert.ok(
    _hasIssue(
      candidateReport,
      "fields.0.candidates.0.heading",
      "height-overflow",
    ) &&
      _hasIssue(
        candidateReport,
        "fields.0.candidates.0.value",
        "height-overflow",
      ),
    JSON.stringify(candidateReport.issues),
  );
  const tightenedHeading = _getBounds(
    emptySourceInput,
    tallValue,
    "fields.0.candidates.0.heading",
  );
  assert.ok(tightenedHeading.y + tightenedHeading.height < 190);

  const thickStatusTheme = _patchSemantic(
    { text: { graphic: { data: { stroke: 11 } } } },
    "inter",
  );
  const interFieldReport = fixtures.report(preset, base, thickStatusTheme);
  assert.equal(interFieldReport.ok, false);
  assert.ok(
    _hasIssue(interFieldReport, "fields.0.status", "height-overflow") &&
      _hasIssue(interFieldReport, "fields.1.label", "height-overflow"),
    JSON.stringify(interFieldReport.issues),
  );
  const emptyNextLabelInput = {
    ...base,
    fields: [base.fields[0], { ...base.fields[1], label: "" }],
  };
  const controlReport = fixtures.report(
    preset,
    emptyNextLabelInput,
    thickStatusTheme,
  );
  assert.equal(
    controlReport.issues.some(propEq("slotId", "fields.0.status")),
    false,
    JSON.stringify(controlReport.issues),
  );
});
