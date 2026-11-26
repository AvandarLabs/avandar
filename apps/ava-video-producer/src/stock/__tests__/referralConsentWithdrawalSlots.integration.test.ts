/** Referral Consent Withdrawal slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ReferralConsentWithdrawal/ReferralConsentWithdrawal.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";

const { classic, render, report, slots, theme } =
  ConsentReturnBallotShelfFixtures;
const PRESET = "referral-consent-withdrawal";

test("referral-consent-withdrawal declares header, slip, contact, and history slots conditionally", () => {
  const defaultIds = slots(PRESET, DEFAULT_INPUT).map((slot) => {
    return slot.slotId;
  });
  assert.deepEqual(defaultIds, [
    "labels.example",
    "people.participant",
    "people.worker",
    "permissions.0.recipient",
    "permissions.0.status",
    "permissions.0.purpose",
    "permissions.1.recipient",
    "permissions.1.status",
    "permissions.1.purpose",
    "plannedContacts.0.label",
    "plannedContacts.0.status",
    "plannedContacts.1.label",
    "plannedContacts.1.status",
    "labels.history",
    "priorRecords.0.recipient",
    "priorRecords.0.dateLabel",
    "priorRecords.0.summary",
  ]);
  const hiddenIds = new Set(
    slots(PRESET, {
      ...DEFAULT_INPUT,
      showPurpose: false,
      priorRecords: [],
    }).map((slot) => {
      return slot.slotId;
    }),
  );
  assert.equal(hiddenIds.has("permissions.0.purpose"), false);
  assert.equal(hiddenIds.has("labels.history"), false);
  assert.equal(hiddenIds.has("priorRecords.0.summary"), false);
});

test("referral-consent-withdrawal classifies shipped fixtures honestly across Classic and curated faces", () => {
  const classicSource = classic();
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  fixtures.forEach((fixture) => {
    assert.equal(report(PRESET, fixture.input, classicSource).ok, true);
    assert.doesNotThrow(() => {
      return render(PRESET, fixture.input, classicSource, 150);
    });
    curatedFaces.forEach((font) => {
      const source = theme(font);
      const checked = report(PRESET, fixture.input, source);
      const shouldReject = fixture.id === "dense" && font !== "jetbrainsMono";
      if (shouldReject) {
        assert.equal(checked.ok, false, `${fixture.id}/${font} must reject`);
        assert.ok(
          checked.issues.some((issue) => {
            return issue.slotId === "plannedContacts.0.label";
          }),
        );
        assert.throws(() => {
          return render(PRESET, fixture.input, source, 150);
        });
        return;
      }
      assert.equal(
        checked.ok,
        true,
        `${fixture.id}/${font}:${JSON.stringify(checked.issues)}`,
      );
    });
  });
});
