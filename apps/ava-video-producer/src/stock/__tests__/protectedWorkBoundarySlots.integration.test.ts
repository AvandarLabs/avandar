import assert from "node:assert/strict";
import test from "node:test";
/** Protected Work Boundary checked slot inventory and fixture outcomes. */
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { RevenueBoundaryApertureSupportFixtures as fixtures } from "./RevenueBoundaryApertureSupportFixtures";

const preset = "protected-work-boundary";

test("protected work boundary declares footer, protected, worker, conditional slot, request, and disposition slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map(prop("slotId")),
    [
      "labels.unit",
      "labels.example",
      "labels.protected",
      "workerLabel",
      "slots.0.label",
      "slots.0.kind",
      "slots.0.workLabel",
      "slots.1.label",
      "slots.1.kind",
      "slots.1.workLabel",
      "slots.2.label",
      "slots.2.kind",
      "slots.3.label",
      "slots.3.kind",
      "labels.deferred",
      "request.label",
    ],
  );

  const changedInput = stockContracts[preset].fixtures[3].input;
  const changedIds = fixtures
    .slots(preset, changedInput, fixtures.theme())
    .map(prop("slotId"));
  assert.ok(
    !changedIds.some((slotId) => {
      return slotId.endsWith(".label") && slotId.startsWith("slots.");
    }),
    "hidden slot labels omit slots.*.label",
  );
  assert.ok(changedIds.includes("labels.rescheduled"));
  assert.ok(!changedIds.includes("labels.deferred"));
});

type ProtectedFixture =
  (typeof stockContracts)[typeof preset]["fixtures"][number];

function _assertClassicFixturePaint(fixture: ProtectedFixture) {
  const classicSource = fixtures.theme("arial");
  const classicReport = fixtures.report(preset, fixture.input, classicSource);
  assert.equal(
    classicReport.ok,
    true,
    `${fixture.id}/arial:${JSON.stringify(classicReport.issues)}`,
  );
  [0, 39, 60, 77, 105, 118, 150, 179].forEach((frame) => {
    assert.doesNotThrow(() => {
      return fixtures.render(preset, fixture.input, classicSource, frame);
    });
  });
}

function _assertCuratedFontPaint(fixture: ProtectedFixture, font: string) {
  const source = fixtures.theme(font);
  const report = fixtures.report(preset, fixture.input, source);
  if (fixture.input.request.placement === "defer") {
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
    `${fixture.id}/${font}: reschedule card and link cross visible slot kinds`,
  );
  assert.ok(
    report.issues.some((issue) => {
      return (
        issue.slotId === "slots.3.kind" && issue.reason === "height-overflow"
      );
    }) &&
      report.issues.some((issue) => {
        return (
          issue.slotId === "slots.4.kind" && issue.reason === "height-overflow"
        );
      }),
    `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
  );
  assert.throws(() => {
    return fixtures.render(preset, fixture.input, source, 150);
  });
}

test("protected work boundary classifies all shipped fixtures honestly across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    _assertClassicFixturePaint(fixture);
    (["figtreeStudio", "inter", "jetbrainsMono"] as const).forEach((font) => {
      _assertCuratedFontPaint(fixture, font);
    });
  });
});
