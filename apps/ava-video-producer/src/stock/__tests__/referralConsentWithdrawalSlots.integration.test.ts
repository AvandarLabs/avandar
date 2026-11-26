/** Referral Consent Withdrawal slot inventory and shipped fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ReferralConsentWithdrawal/ReferralConsentWithdrawal.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";

const { render, report, slots, theme } = ConsentReturnBallotShelfFixtures;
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
  const hiddenIds = slots(PRESET, {
    ...DEFAULT_INPUT,
    showPurpose: false,
    priorRecords: [],
  }).map((slot) => {
    return slot.slotId;
  });
  assert.equal(hiddenIds.includes("permissions.0.purpose"), false);
  assert.equal(hiddenIds.includes("labels.history"), false);
  assert.equal(hiddenIds.includes("priorRecords.0.summary"), false);
});

test("referral-consent-withdrawal classifies shipped fixtures honestly across Classic and curated faces", () => {
  const curatedFaces = ["figtreeStudio", "inter", "jetbrainsMono"] as const;
  fixtures.forEach((fixture) => {
    assert.equal(
      report(PRESET, fixture.input, DEFAULT_VIDEO_THEME_SOURCE).ok,
      true,
    );
    assert.doesNotThrow(() => {
      return render(PRESET, fixture.input, DEFAULT_VIDEO_THEME_SOURCE, 150);
    });
    curatedFaces.forEach((font) => {
      const source = theme(font);
      const checked = report(PRESET, fixture.input, source);
      if (fixture.id === "dense") {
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
