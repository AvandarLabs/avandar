/** Referral Consent Withdrawal checked SVG paint parity across faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getConsentTurnFromPermissionsAndFrame } from "../presets/ReferralConsentWithdrawal/getConsentTurnFromPermissionsAndFrame";
import { DEFAULT_INPUT } from "../presets/ReferralConsentWithdrawal/ReferralConsentWithdrawal.fixtures";
import { getConsentTimelineFromTheme } from "../presets/ReferralConsentWithdrawal/ReferralConsentWithdrawalTextGeometry";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const { patchDataText, render, report, slots } =
  ConsentReturnBallotShelfFixtures;
const PRESET = "referral-consent-withdrawal";

const PRIMARY_INSTANCES = ["figtreeStudio", "inter", "jetbrainsMono"].flatMap(
  (font) => {
    return [400, 500, 600, 700].map((weight) => {
      return { font, weight };
    });
  },
);

test("referral-consent-withdrawal keeps painted text identical to preflight across primary faces", () => {
  PRIMARY_INSTANCES.forEach(({ font, weight }) => {
    const source = patchDataText({ font, weight });
    const checked = report(PRESET, DEFAULT_INPUT, source);
    assert.equal(checked.ok, true, `${font}@${weight} must pass`);
    const markup = render(PRESET, DEFAULT_INPUT, source, 0);
    slots(PRESET, DEFAULT_INPUT, source).forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    });
  });
});

test("referral-consent-withdrawal matches live moving contact poses and swapped statuses", () => {
  const source = patchDataText({ font: "figtreeStudio", weight: 400 });
  const resolved = makeResolvedVideoThemeFromSource(source);
  const timeline = getConsentTimelineFromTheme(DEFAULT_INPUT, resolved);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  [64, 150].forEach((frame) => {
    const pose = timeline[frame];
    const liveTurn = getConsentTurnFromPermissionsAndFrame({
      frame,
      permissions: DEFAULT_INPUT.permissions,
      permissionId: "housing",
      motion,
    });
    const liveProgress = motion.ramp(
      frame,
      60,
      motion.scale(16),
      motion.entrance.easing,
    );
    const liveX = Motion.mix({ t: liveProgress, from: 520, to: 560 });
    const liveY = 194 - 20 * Math.sin(liveProgress * Math.PI);
    assert.ok(Math.abs(liveTurn - pose.permissionTurns[0]) < 1e-5);
    assert.ok(Math.abs(liveX - pose.contacts[0].x) < 1e-5);
    assert.ok(Math.abs(liveY - pose.contacts[0].y) < 1e-5);
    const markup = render(PRESET, DEFAULT_INPUT, source, frame);
    const declared = slots(PRESET, DEFAULT_INPUT, source);
    const contactLabel = declared.find((slot) => {
      return slot.slotId === "plannedContacts.0.label";
    });
    const contactStatus = declared.find((slot) => {
      return slot.slotId === "plannedContacts.0.status";
    });
    assert.ok(contactLabel && contactStatus);
    const expectedStatus =
      liveProgress === 1
        ? DEFAULT_INPUT.labels.held
        : DEFAULT_INPUT.labels.withdrawn;
    const measuredLabel = getStockTextLayoutFromSlot(contactLabel);
    const measuredStatus = getStockTextLayoutFromSlot({
      ...contactStatus,
      text: expectedStatus,
    });
    assert.equal(measuredLabel.ok, true);
    assert.equal(measuredStatus.ok, true);
    assertGeospatialSlotPaint(measuredLabel.value, markup, {
      x: liveX + 10,
      y: liveY + 16,
    });
    assertGeospatialSlotPaint(measuredStatus.value, markup, {
      x: liveX + 10,
      y: liveY + 64,
    });
  });
});

test("referral-consent-withdrawal exercises Classic, hidden toggles, and throwing render paths", () => {
  const hiddenInput = {
    ...DEFAULT_INPUT,
    showPurpose: false,
    priorRecords: [],
  };
  const hiddenMarkup = render(
    PRESET,
    hiddenInput,
    patchDataText({ font: "figtreeStudio", weight: 400 }),
    150,
  );
  assert.equal(hiddenMarkup.includes("permissions.0.purpose"), false);
  assert.equal(hiddenMarkup.includes("labels.history"), false);
  const unsupported = {
    ...DEFAULT_INPUT,
    labels: { ...DEFAULT_INPUT.labels, example: "Unsupported 界" },
  };
  assert.doesNotThrow(() => {
    return render(PRESET, unsupported, DEFAULT_VIDEO_THEME_SOURCE, 150);
  });
  assert.throws(() => {
    return render(
      PRESET,
      unsupported,
      patchDataText({ font: "figtreeStudio", weight: 400 }),
      150,
    );
  });
});
