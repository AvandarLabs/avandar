import assert from "node:assert/strict";
import test from "node:test";
/** PDF Grid Reconstruction checked slot inventory and fixture checks. */
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import { GeneralPdfProvenanceFixtures as fixtures } from "./GeneralPdfProvenanceFixtures";

const preset = "pdf-grid-reconstruction";

test("pdf grid reconstruction declares headings, conditional whitespace qualifier, column headers, and literal cell lines", () => {
  const input = stockContracts[preset].defaultInput;
  assert.deepEqual(fixtures.slots(preset, input).map(prop("slotId")), [
    "copy.context",
    "evidenceLabel",
    "copy.source",
    "copy.result",
    "grid.source.columnLabels.0",
    "grid.source.columnLabels.1",
    "grid.source.rows.0.cells.0.lines.0",
    "grid.source.rows.0.cells.1.lines.0",
    "grid.source.rows.1.cells.0.lines.0",
    "grid.source.rows.1.cells.1.lines.0",
    "grid.result.columnLabels.0",
    "grid.result.columnLabels.1",
    "grid.result.rows.0.cells.0.lines.0",
    "grid.result.rows.0.cells.1.lines.0",
    "grid.result.rows.1.cells.0.lines.0",
    "grid.result.rows.1.cells.1.lines.0",
  ]);
  const whitespaceSlots = fixtures.slots(preset, {
    ...input,
    signal: "whitespace",
  });
  assert.ok(
    whitespaceSlots.some((slot) => {
      return (
        slot.slotId === "signal.inferredLayout" &&
        slot.text === "Inferred layout"
      );
    }),
  );
  assert.equal(whitespaceSlots.length, 17);
});

type PdfGridFixture =
  (typeof stockContracts)[typeof preset]["fixtures"][number];

function _assertClassicFixturePaint(fixture: PdfGridFixture) {
  const classicSource = getChartSource("arial");
  const classicReport = fixtures.report(preset, fixture.input, classicSource);
  assert.equal(
    classicReport.ok,
    true,
    `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
  );
  [0, 56, 106, 122, 150, 179].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(preset, fixture.input, classicSource, frame);
    });
  });
}

function _assertCuratedFontPaint(fixture: PdfGridFixture, font: string) {
  const source = getChartSource(font);
  const report = fixtures.report(preset, fixture.input, source);
  if (fixture.id === "dense") {
    assert.equal(report.ok, false, `dense/${font} contains CJK and emoji`);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "grid.source.rows.0.cells.1.lines.0" &&
          issue.reason === "unsupported-sequence"
        );
      }),
    );
    return;
  }
  assert.equal(
    report.ok,
    true,
    `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
  );
  const beforeResult = fixtures.render(preset, fixture.input, source, 80);
  const afterResult = fixtures.render(preset, fixture.input, source, 150);
  const expectedBefore = 4 + 2 + 4;
  const expectedAfter = 4 + 2 + 4 + 2 + 4;
  assert.equal(
    (beforeResult.match(/<text\b/g) ?? []).length,
    expectedBefore,
    `${fixture.id}/${font}/frame-80`,
  );
  assert.equal(
    (afterResult.match(/<text\b/g) ?? []).length,
    expectedAfter,
    `${fixture.id}/${font}/frame-150`,
  );
}

test("pdf grid reconstruction shipped fixtures pass Classic and curated faces with dense classified as Classic-only", () => {
  const curatedFonts = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    _assertClassicFixturePaint(fixture);
    curatedFonts.forEach((font) => {
      _assertCuratedFontPaint(fixture, font);
    });
  });
});
