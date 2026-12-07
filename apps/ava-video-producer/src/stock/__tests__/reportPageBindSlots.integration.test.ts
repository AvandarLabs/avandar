import assert from "node:assert/strict";
import test from "node:test";
/** Report Page Bind checked slot inventory and fixture outcomes. */
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { ConflictLatchBlocksReportFixtures as fixtures } from "./ConflictLatchBlocksReportFixtures";

const preset = "report-page-bind";

test("report page bind declares header, section copy, conditional page numbers, and tray slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map(prop("slotId")),
    [
      "reportTitle",
      "byline",
      "formatLabel",
      "sections.0.heading",
      "sections.0.body",
      "sections.0.pageNumber",
      "sections.1.heading",
      "sections.1.body",
      "sections.1.pageNumber",
      "destinationLabel",
    ],
  );

  const minimumInput = stockContracts[preset].fixtures[1].input;
  const minimumIds = fixtures
    .slots(preset, minimumInput, fixtures.theme())
    .map(prop("slotId"));
  assert.ok(
    !minimumIds.some((slotId) => {
      return slotId.endsWith(".pageNumber");
    }),
    "hidden page numbers omit sections.*.pageNumber slots",
  );
  assert.equal(minimumIds.length, 8);

  const changedInput = stockContracts[preset].fixtures[3].input;
  const changedIds = fixtures
    .slots(preset, changedInput, fixtures.theme())
    .map(prop("slotId"));
  assert.equal(changedIds.length, 13);
  assert.ok(changedIds.includes("sections.2.pageNumber"));
});

type ReportPageFixture =
  (typeof stockContracts)[typeof preset]["fixtures"][number];

function _assertClassicFixturePaint(fixture: ReportPageFixture) {
  const classicSource = fixtures.theme("arial");
  const classicReport = fixtures.report(preset, fixture.input, classicSource);
  assert.equal(
    classicReport.ok,
    true,
    `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
  );
  [0, 12, 38, 60, 104, 120, 150, 179].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(preset, fixture.input, classicSource, frame);
    });
  });
}

function _assertCuratedFontPaint(fixture: ReportPageFixture, font: string) {
  const source = fixtures.theme(font);
  const report = fixtures.report(preset, fixture.input, source);
  assert.equal(
    report.ok,
    false,
    `${fixture.id}/${font}: formatLabel escapes growing ReportHeaderPaper`,
  );
  assert.ok(
    report.issues.some((issue) => {
      return issue.slotId === "formatLabel" && issue.reason === "word-overflow";
    }),
    `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
  );
  if (fixture.input.showPageNumbers) {
    assert.ok(
      report.issues.some((issue) => {
        return issue.slotId.endsWith(".pageNumber");
      }),
      `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
    );
  }
  assert.throws(() => {
    return fixtures.render(preset, fixture.input, source, 150);
  });

  if (fixture.id === "dense") {
    return;
  }
  const fittingControl = {
    ...fixture.input,
    formatLabel: " ",
    showPageNumbers: false,
  };
  const cleanReport = fixtures.report(preset, fittingControl, source);
  assert.equal(
    cleanReport.ok,
    true,
    `${fixture.id}/${font}/control:${JSON.stringify(cleanReport.issues)}`,
  );
  assert.ok(
    fixtures.render(preset, fittingControl, source, 150).includes("<text"),
  );
}

test("report page bind classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    _assertClassicFixturePaint(fixture);
    (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
      _assertCuratedFontPaint(fixture, font);
    });
  });
});
