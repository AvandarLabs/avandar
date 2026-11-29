/** Person-Led Support Calendar slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { SupportAllocationAlignmentGisFixtures as fixtures } from "./SupportAllocationAlignmentGisFixtures";

const preset = "person-led-support-calendar";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("person-led support calendar declares people, copy, grid, existing, proposal, and agreed slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "people.participant",
    "people.worker",
    "copy.goal",
    "copy.example",
    "copy.agreement",
    "days.0.label",
    "days.1.label",
    "timeBands.0.label",
    "timeBands.1.label",
    "commitments.0.label",
    "commitments.1.proposalLabel",
    "commitments.1.label",
  ]);
  const denseIds = _getSlotIds(stockContracts[preset].fixtures[2].input);
  assert.equal(denseIds.length, 18);
  assert.ok(denseIds.includes("commitments.4.proposalLabel"));
  assert.ok(denseIds.includes("commitments.4.label"));
  const hiddenGhost = {
    ...stockContracts[preset].fixtures[1].input,
    showOriginalAppointment: false,
  };
  [fixtures.classic(), fixtures.theme("figtreeStudio")].forEach((source) => {
    const markup = fixtures.render(preset, hiddenGhost, source, 76);
    assert.doesNotMatch(markup, /data-proposal-ghost=/);
  });
});

test("person-led support calendar classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.classic();
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 36, 76, 120, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });

    curatedFaces.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      if (fixture.id === "minimum") {
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        [0, 36, 76, 120, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
        return;
      }
      assert.equal(report.ok, false, `${fixture.id}/${font} must reject`);
      assert.ok(
        report.issues.every((issue) => {
          return (
            issue.reason === "word-overflow" ||
            issue.reason === "height-overflow" ||
            issue.reason === "line-overflow"
          );
        }),
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      assert.throws(() => {
        return fixtures.render(preset, fixture.input, source, 44);
      });
    });
  });
});
