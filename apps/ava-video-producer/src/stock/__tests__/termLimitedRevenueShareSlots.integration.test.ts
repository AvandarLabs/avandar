import assert from "node:assert/strict";
import test from "node:test";
/** Term Limited Revenue Share checked slot inventory and fixture outcomes. */
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { RevenueBoundaryApertureSupportFixtures as fixtures } from "./RevenueBoundaryApertureSupportFixtures";

const preset = "term-limited-revenue-share";

test("term limited revenue share declares header, period, optional amount, term, ruler, and legend slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map(prop("slotId")),
    [
      "arrangement.label",
      "money.unitLabel",
      "copy.receipts",
      "periods.0.label",
      "periods.0.amounts.0",
      "periods.0.amounts.1",
      "periods.0.amounts.2",
      "periods.1.label",
      "periods.1.amounts.0",
      "periods.1.amounts.1",
      "periods.1.amounts.2",
      "arrangement.termBoundaryLabel",
      "ruler.start",
      "ruler.end",
      "copy.operating",
      "copy.distribution",
      "copy.retained",
      "copy.example",
    ],
  );

  const changedInput = stockContracts[preset].fixtures[3].input;
  const changedIds = fixtures
    .slots(preset, changedInput, fixtures.theme())
    .map(prop("slotId"));
  assert.ok(
    !changedIds.some((slotId) => {
      return slotId.includes(".amounts.");
    }),
    "hidden amounts omit periods.*.amounts.* slots",
  );
  assert.equal(changedIds.length, 12);
});

type TermFixture = (typeof stockContracts)[typeof preset]["fixtures"][number];

function _assertClassicFixturePaint(fixture: TermFixture) {
  const classicSource = fixtures.theme("arial");
  const classicReport = fixtures.report(preset, fixture.input, classicSource);
  assert.equal(
    classicReport.ok,
    true,
    `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
  );
  [0, 12, 66, 80, 96, 150, 179].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(preset, fixture.input, classicSource, frame);
    });
  });
}

function _assertStackedControlPaint(fixture: TermFixture, font: string) {
  const source = fixtures.theme(font);
  if (fixture.id === "dense") {
    return;
  }
  const stackedControl = {
    ...fixture.input,
    arrangementLayout: "stacked" as const,
  };
  const cleanReport = fixtures.report(preset, stackedControl, source);
  assert.equal(
    cleanReport.ok,
    true,
    `${fixture.id}/${font}/stacked:${JSON.stringify(cleanReport.issues)}`,
  );
  assert.ok(
    fixtures.render(preset, stackedControl, source, 150).includes("<text"),
  );
}

function _assertCuratedFontPaint(fixture: TermFixture, font: string) {
  const source = fixtures.theme(font);
  const report = fixtures.report(preset, fixture.input, source);
  if (fixture.input.arrangementLayout === "stacked") {
    assert.equal(
      report.ok,
      true,
      `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
    );
    assert.ok(
      fixtures.render(preset, fixture.input, source, 150).includes("<text"),
    );
    return;
  }
  assert.equal(
    report.ok,
    false,
    `${fixture.id}/${font}: side-by-side termBoundaryLabel collides with TermTurn arc`,
  );
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "arrangement.termBoundaryLabel" &&
        issue.reason === "word-overflow"
      );
    }),
    `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
  );
  assert.throws(() => {
    return fixtures.render(preset, fixture.input, source, 150);
  });
  _assertStackedControlPaint(fixture, font);
}

test("term limited revenue share classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    _assertClassicFixturePaint(fixture);
    (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
      _assertCuratedFontPaint(fixture, font);
    });
  });
});
