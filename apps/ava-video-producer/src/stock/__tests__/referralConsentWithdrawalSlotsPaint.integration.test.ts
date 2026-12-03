/** Referral Consent Withdrawal checked SVG paint parity across faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Motion } from "../../motion";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { ConsentCheckedLabel } from "../presets/ReferralConsentWithdrawal/ConsentCheckedLabel";
import { getConsentTurnFromPermissionsAndFrame } from "../presets/ReferralConsentWithdrawal/getConsentTurnFromPermissionsAndFrame";
import { DEFAULT_INPUT } from "../presets/ReferralConsentWithdrawal/ReferralConsentWithdrawal.fixtures";
import { getConsentTimelineFromTheme } from "../presets/ReferralConsentWithdrawal/ReferralConsentWithdrawalTextGeometry";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const { classic, patchDataText, render, renderDirect, report, slots } =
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

function _assertContactSlotPaintAt(
  source: ReturnType<typeof patchDataText>,
  frame: number,
  liveX: number,
  liveY: number,
  expectedStatus: string,
): void {
  const markup = render(PRESET, DEFAULT_INPUT, source, frame);
  const declared = slots(PRESET, DEFAULT_INPUT, source);
  const contactLabel = declared.find(
    propEq("slotId", "plannedContacts.0.label"),
  );
  const contactStatus = declared.find(
    propEq("slotId", "plannedContacts.0.status"),
  );
  assert.ok(contactLabel && contactStatus);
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
}

function _assertConsentContactAtFrame(
  source: ReturnType<typeof patchDataText>,
  frame: number,
): void {
  const resolved = makeResolvedVideoThemeFromSource(source);
  const pose = getConsentTimelineFromTheme(DEFAULT_INPUT, resolved)[frame];
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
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
  assert.ok(Math.abs(liveTurn - pose.permissionTurns[0]) < 1e-4);
  assert.ok(Math.abs(liveX - pose.contacts[0].x) < 1e-4);
  assert.ok(Math.abs(liveY - pose.contacts[0].y) < 1e-4);
  const expectedStatus =
    liveProgress === 1
      ? DEFAULT_INPUT.labels.held
      : DEFAULT_INPUT.labels.withdrawn;
  _assertContactSlotPaintAt(source, frame, liveX, liveY, expectedStatus);
}

test("referral-consent-withdrawal matches live moving contact poses and swapped statuses", () => {
  const source = patchDataText({ font: "figtreeStudio", weight: 400 });
  [64, 150].forEach((frame) => {
    _assertConsentContactAtFrame(source, frame);
  });
});

test("referral-consent-withdrawal admits Classic, hides disabled toggles, and throws on isolated invalid paint", () => {
  const source = patchDataText({ font: "figtreeStudio", weight: 400 });
  const hiddenInput = {
    ...DEFAULT_INPUT,
    showPurpose: false,
    priorRecords: [],
  };
  const hiddenMarkup = render(PRESET, hiddenInput, source, 150);
  assert.equal(hiddenMarkup.includes("permissions.0.purpose"), false);
  assert.equal(hiddenMarkup.includes("labels.history"), false);
  const isolatedUnsupported = {
    ...DEFAULT_INPUT,
    priorRecords: [
      { ...DEFAULT_INPUT.priorRecords[0], summary: "Unsupported 界" },
    ],
  };
  assert.doesNotThrow(() => {
    return render(PRESET, isolatedUnsupported, classic(), 150);
  });
  assert.throws(() => {
    return renderDirect(PRESET, isolatedUnsupported, source, 150);
  }, /priorRecords\.0\.summary/);
  const declared = slots(PRESET, DEFAULT_INPUT, source);
  assert.throws(() => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source,
        element: "none",
        children: createElement(
          StockTextSlotsContext.Provider,
          { value: declared },
          createElement(
            "svg",
            null,
            createElement(ConsentCheckedLabel, {
              slotId: "labels.example",
              text: "Drifted live text",
            }),
          ),
        ),
      }),
    );
  }, /invalid-input slotContext/);
});
