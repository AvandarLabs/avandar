/** Recipient Confirmed Handover slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { stockContracts } from "../registry/stockContracts";
import { HandoverConvoyPracticeSatchelFixtures as fixtures } from "./HandoverConvoyPracticeSatchelFixtures";

const preset = "recipient-confirmed-handover";

const STATIC_LABEL_IDS = [
  "scenarioCaption",
  "participantLabels.deliveryTeam",
  "participantLabels.recipient",
  "receiptLabels.offered",
  "receiptLabels.selected",
  "receiptLabels.retained",
  "receiptLabels.teamCopy",
  "receiptLabels.recipientCopy",
];

function _getSlotIds(input: unknown): string[] {
  return fixtures.slots(preset, input, fixtures.theme()).map(prop("slotId"));
}

test("recipient confirmed handover declares outside labels, optional quantities, receipt rows, and optional initials", () => {
  const defaultInput = stockContracts[preset].defaultInput;
  assert.deepEqual(_getSlotIds(defaultInput), [
    ...STATIC_LABEL_IDS,
    "contents.0.label",
    "contents.0.quantity",
    "contents.1.label",
    "contents.1.quantity",
    "contents.2.label",
    "contents.2.quantity",
    "receiptLabels.heading",
    "receipt.rows.0.label",
    "receipt.rows.0.received",
    "receipt.rows.1.label",
    "receipt.rows.1.received",
    "receipt.rows.2.label",
    "receipt.rows.2.received",
    "receiptLabels.acknowledgement",
  ]);
  const changedInput = stockContracts[preset].fixtures[3].input;
  assert.deepEqual(_getSlotIds(changedInput), [
    ...STATIC_LABEL_IDS,
    "contents.0.label",
    "contents.1.label",
    "contents.2.label",
    "receiptLabels.heading",
    "receipt.rows.0.label",
    "receipt.rows.0.received",
    "receipt.rows.1.label",
    "receipt.rows.1.received",
    "receipt.rows.2.label",
    "receipt.rows.2.received",
    "receiptLabels.acknowledgement",
    "initialsText",
  ]);
});

test("recipient confirmed handover admits every shipped fixture across Classic and curated faces", () => {
  stockContracts[preset].fixtures.forEach((fixture) => {
    (["arial", "figtreeStudio", "inter", "jetbrainsMono"] as const).forEach(
      (font) => {
        const source = fixtures.theme(font);
        const report = fixtures.report(preset, fixture.input, source);
        assert.equal(
          report.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(report.issues)}`,
        );
        [0, 34, 62, 114, 150, 179].forEach((frame) => {
          assert.doesNotThrow(() => {
            return fixtures.render(preset, fixture.input, source, frame);
          });
        });
      },
    );
  });
});
