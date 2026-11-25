/** Wide Table To Observations face, strip card, and clearance boundaries. */
import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { PanelJigTableWeaveFixtures as fixtures } from "./PanelJigTableWeaveFixtures";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../presets/WideTableToObservations/WideTableToObservations.schema";

const preset = "wide-table-to-observations";

function _createClearedInput(): Input {
  return {
    ...stockContracts[preset].fixtures[3].input,
    measures: [
      { id: "received", label: "Received", unit: " " },
      { id: "used", label: "Used", unit: " " },
    ],
    subjects: [
      {
        id: "a",
        label: " ",
        values: [
          { measureId: "received", value: 12 },
          { measureId: "used", value: 8 },
        ],
      },
      {
        id: "b",
        label: " ",
        values: [
          { measureId: "received", value: 5 },
          { measureId: "used", value: null },
        ],
      },
    ],
  };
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

test("wide table to observations admits JetBrains Mono and rejects Inter on the same measure heading face boundary", () => {
  const base = _createClearedInput();
  const boundaryInput: Input = {
    ...base,
    measures: [
      { id: "received", label: "W".repeat(18), unit: " " },
      base.measures[1],
    ],
  };
  const monoSource = fixtures.patchDataText({
    font: "jetbrainsMono",
    lineHeight: 2.0,
    letterSpacing: 0.3,
  });
  const interSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.0,
    letterSpacing: 0.3,
  });
  assert.equal(fixtures.report(preset, boundaryInput, monoSource).ok, true);
  assert.doesNotThrow(() => {
    return fixtures.render(preset, boundaryInput, monoSource, 150);
  });
  const interReport = fixtures.report(preset, boundaryInput, interSource);
  assert.equal(interReport.ok, false);
  assert.ok(
    _hasIssue(interReport, "source.measures.0.label", "height-overflow") ||
      _hasIssue(interReport, "strips.0.0.measure", "height-overflow"),
    JSON.stringify(interReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, boundaryInput, interSource, 150);
  });
});

test("wide table to observations enforces obstacle-free vertical clearance between context and source captions", () => {
  const base = _createClearedInput();
  const stackedInput: Input = {
    ...base,
    copy: {
      ...base.copy,
      context: `${"W".repeat(33)}g`,
    },
  };
  const compactSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 1.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const tallSource = fixtures.patchDataText({
    font: "inter",
    lineHeight: 2.4,
    weight: 700,
    letterSpacing: 0.4,
  });
  const passReport = fixtures.report(preset, stackedInput, compactSource);
  assert.equal(passReport.ok, true, JSON.stringify(passReport.issues));
  const failReport = fixtures.report(preset, stackedInput, tallSource);
  assert.equal(failReport.ok, false);
  assert.ok(
    _hasIssue(failReport, "copy.context", "height-overflow") &&
      _hasIssue(failReport, "copy.source", "height-overflow"),
    JSON.stringify(failReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(preset, stackedInput, tallSource, 36);
  }, /copy\.context|copy\.source/);
});

test("wide table to observations detects source-guide overlap on shipped default and omitted-strip stacking on minimum", () => {
  const source = fixtures.theme("figtreeStudio");
  const defaultReport = fixtures.report(
    preset,
    stockContracts[preset].defaultInput,
    source,
  );
  assert.equal(defaultReport.ok, false);
  assert.ok(
    defaultReport.issues.some((issue) => {
      return issue.slotId === "strips.0.1.guide";
    }) &&
      defaultReport.issues.some((issue) => {
        return issue.slotId === "source.measures.0.unit";
      }),
    JSON.stringify(defaultReport.issues),
  );
  assert.throws(() => {
    return fixtures.render(
      preset,
      stockContracts[preset].defaultInput,
      source,
      36,
    );
  });

  const minimumReport = fixtures.report(
    preset,
    stockContracts[preset].fixtures[1].input,
    source,
  );
  assert.equal(minimumReport.ok, false);
  assert.ok(
    minimumReport.issues.some((issue) => {
      return issue.slotId === "strips.0.0.subject";
    }),
    JSON.stringify(minimumReport.issues),
  );
});
