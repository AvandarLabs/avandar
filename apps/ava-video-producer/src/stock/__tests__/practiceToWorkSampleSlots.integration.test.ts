/** Practice To Work Sample slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { stockContracts } from "../registry/stockContracts";
import { HandoverConvoyPracticeSatchelFixtures as fixtures } from "./HandoverConvoyPracticeSatchelFixtures";

const preset = "practice-to-work-sample";

test("practice to work sample declares header, settings, workpieces, caption, learner, and measurement slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(
    fixtures.slots(preset, defaultInput, fixtures.theme()).map((slot) => {
      return slot.slotId;
    }),
    [
      "task.instruction",
      "settingLabels.practice",
      "settingLabels.application",
      "workpieces.applicationLabel",
      "caption",
      "workpieces.practiceLabel",
      "learnerLabel",
      "measurements.practice",
      "measurements.application",
    ],
  );
});

function _assertCuratedFixture(
  fixtureId: string,
  input: unknown,
  font: "figtreeStudio" | "inter" | "jetbrainsMono",
): void {
  const source = fixtures.theme(font);
  const report = fixtures.report(preset, input, source);
  if (fixtureId === "dense") {
    assert.equal(report.ok, false, `dense/${font} must reject CJK`);
    assert.ok(
      report.issues.every((issue) => {
        return issue.reason === "unsupported-sequence";
      }),
      JSON.stringify(report.issues),
    );
    return;
  }
  if (fixtureId === "default") {
    assert.equal(report.ok, false, `default/${font} wood grain hits label`);
    assert.ok(
      report.issues.some((issue) => {
        return (
          issue.slotId === "measurements.application" &&
          issue.reason === "height-overflow"
        );
      }),
      JSON.stringify(report.issues),
    );
    return;
  }
  assert.equal(
    report.ok,
    true,
    `${fixtureId}/${font}:${JSON.stringify(report.issues)}`,
  );
  assert.doesNotThrow(() => {
    return fixtures.render(preset, input, source, 150);
  });
}

test("practice to work sample classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 40, 72, 100, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });
    curatedFaces.forEach((font) => {
      _assertCuratedFixture(fixture.id, fixture.input, font);
    });
  });
});
