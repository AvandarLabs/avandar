/** Referral Return Acknowledgement slot inventory and fixture outcomes. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ReferralReturnAcknowledgement/ReferralReturnAcknowledgement.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";

const { classic, render, report, slots, theme } =
  ConsentReturnBallotShelfFixtures;
const PRESET = "referral-return-acknowledgement";

test("referral-return-acknowledgement switches between ledger and lane state caption slots", () => {
  const ledgerIds = slots(PRESET, DEFAULT_INPUT).map((slot) => {
    return slot.slotId;
  });
  assert.deepEqual(ledgerIds, [
    "sceneLabel",
    "services.referring",
    "services.receiving",
    "referrals.0.personLabel",
    "referrals.1.personLabel",
    "referrals.2.personLabel",
    "ledger.waiting.value",
    "ledger.waiting.label",
    "ledger.attendedOpen.value",
    "ledger.attendedOpen.label",
    "ledger.closed.value",
    "ledger.closed.label",
    "ledger.referrals.value",
    "ledger.referrals.label",
    "ledger.attendance.value",
    "ledger.attendance.label",
    "ledger.returned.value",
    "ledger.returned.label",
  ]);
  const captionIds = new Set(
    slots(PRESET, {
      ...DEFAULT_INPUT,
      showLedger: false,
    }).map((slot) => {
      return slot.slotId;
    }),
  );
  assert.equal(captionIds.has("referrals.0.stateCaption"), true);
  assert.equal(captionIds.has("ledger.waiting.value"), false);
});

test("referral-return-acknowledgement classifies shipped fixtures across Classic and curated faces", () => {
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
      const shouldPass =
        fixture.id === "minimum" ||
        (fixture.id === "dense" && font === "jetbrainsMono");
      if (shouldPass) {
        assert.equal(
          checked.ok,
          true,
          `${fixture.id}/${font}:${JSON.stringify(checked.issues)}`,
        );
        return;
      }
      assert.equal(checked.ok, false, `${fixture.id}/${font} must reject`);
      assert.throws(() => {
        return render(PRESET, fixture.input, source, 150);
      });
    });
  });
});
