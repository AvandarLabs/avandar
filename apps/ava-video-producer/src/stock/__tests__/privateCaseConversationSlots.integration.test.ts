/** Private Case Conversation slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { ParcelPopulationConversationWorksFixtures as fixtures } from "./ParcelPopulationConversationWorksFixtures";
import type { Input } from "../presets/PrivateCaseConversation/PrivateCaseConversation.schema";

const preset = "private-case-conversation";

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

function _createClearSupporterInput(base: Readonly<Input>): Input {
  return {
    ...base,
    people: base.people.map((person) => {
      return person.role === "supporter" ? { ...person, label: "" } : person;
    }),
  };
}

test("private case conversation declares headers, room labels, and all three person slots", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    "copy.example",
    "requestLabel",
    "roomLabels.meeting",
    "copy.hold",
    "roomLabels.waiting",
    "copy.acknowledgement",
    "people.0.label",
    "people.1.label",
    "people.2.label",
  ]);
  const clearInput = _createClearSupporterInput(defaultInput);
  assert.equal(fixtures.report(preset, clearInput, fixtures.theme()).ok, true);
});

test("private case conversation classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  stockContracts[preset].fixtures.forEach((fixture) => {
    const classic = fixtures.theme("arial");
    assert.equal(fixtures.report(preset, fixture.input, classic).ok, true);
    [0, 44, 64, 84, 150, 179].forEach((frame) => {
      assert.doesNotThrow(() => {
        return fixtures.render(preset, fixture.input, classic, frame);
      });
    });

    curatedFaces.forEach((font) => {
      const source = fixtures.theme(font);
      const report = fixtures.report(preset, fixture.input, source);
      assert.equal(report.ok, false, `${fixture.id}/${font} must reject`);
      assert.ok(
        report.issues.some((issue) => {
          return (
            issue.slotId === "people.2.label" &&
            issue.reason === "word-overflow"
          );
        }),
        `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
      );
      assert.throws(() => {
        return fixtures.render(preset, fixture.input, source, 64);
      });
    });
  });
});
