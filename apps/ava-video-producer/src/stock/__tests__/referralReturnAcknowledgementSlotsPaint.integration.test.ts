/** Referral Return Acknowledgement checked SVG paint parity across faces. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getReferralLaneStateFromFrame } from "../presets/ReferralReturnAcknowledgement/getReferralLaneStateFromFrame";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ReferralReturnAcknowledgement/ReferralReturnAcknowledgement.fixtures";
import { getReturnTimelineFromTheme } from "../presets/ReferralReturnAcknowledgement/ReferralReturnAcknowledgementTextGeometry";
import { ReferralReturnCheckedLabel } from "../presets/ReferralReturnAcknowledgement/ReferralReturnCheckedLabel";
import { StockTextSlotsContext } from "../primitives/StockTextSlotsContext";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import { assertGeospatialSlotPaint } from "./geospatialSlotAssertions";

const { classic, patchDataText, render, renderDirect, report, slots } =
  ConsentReturnBallotShelfFixtures;
const PRESET = "referral-return-acknowledgement";

const PRIMARY_INSTANCES = ["figtreeStudio", "inter", "jetbrainsMono"].flatMap(
  (font) => {
    return [400, 500, 600, 700].map((weight) => {
      return { font, weight };
    });
  },
);

const CLEAN_STATIONARY_INPUT = {
  ...fixtures[1].input,
  referrals: [
    { id: "r1", personLabel: "Person A", attended: false, acknowledged: false },
  ],
};

test("referral-return-acknowledgement keeps painted text identical to preflight across faces", () => {
  PRIMARY_INSTANCES.forEach(({ font, weight }) => {
    const source = patchDataText({ font, weight });
    const checked = report(PRESET, CLEAN_STATIONARY_INPUT, source);
    assert.equal(checked.ok, true, `${font}@${weight} must pass`);
    const markup = render(PRESET, CLEAN_STATIONARY_INPUT, source, 150);
    slots(PRESET, CLEAN_STATIONARY_INPUT, source).forEach((slot) => {
      const measured = getStockTextLayoutFromSlot(slot);
      assert.equal(measured.ok, true, slot.slotId);
      assertGeospatialSlotPaint(measured.value, markup);
    });
  });
});

test("referral-return-acknowledgement matches live moving lane coordinates and timeline", () => {
  const movingInput = {
    ...fixtures[1].input,
    referrals: [
      { id: "r1", personLabel: "AA", attended: true, acknowledged: true },
    ],
  };
  const source = patchDataText({ font: "figtreeStudio", weight: 400 });
  const resolved = makeResolvedVideoThemeFromSource(source);
  const timeline = getReturnTimelineFromTheme(movingInput, resolved);
  const motion = makeVideoMotionFromTokens(resolved.semantic.motion);
  assert.equal(report(PRESET, movingInput, source).ok, true);
  [55, 110].forEach((frame) => {
    const pose = timeline[frame].lanes[0];
    const live = getReferralLaneStateFromFrame({
      referral: movingInput.referrals[0],
      index: 0,
      frame,
      input: movingInput,
      motion,
    });
    assert.ok(Math.abs(live.x - pose.x) < 1e-4);
    assert.ok(Math.abs(live.receiptX - pose.receiptX) < 1e-4);
    assert.equal(live.state, pose.state);
    const markup = render(PRESET, movingInput, source, frame);
    const personSlot = slots(PRESET, movingInput, source).find(
      propEq("slotId", "referrals.0.personLabel"),
    );
    assert.ok(personSlot);
    const measured = getStockTextLayoutFromSlot(personSlot);
    assert.equal(measured.ok, true);
    assertGeospatialSlotPaint(measured.value, markup, {
      x: live.x + 22,
      y: live.y - 5,
    });
  });
});

test("referral-return-acknowledgement admits Classic, renders caption mode, and throws on isolated invalid paint", () => {
  const captionInput = { ...CLEAN_STATIONARY_INPUT, showLedger: false };
  const source = patchDataText({ font: "figtreeStudio", weight: 400 });
  const captionMarkup = render(PRESET, captionInput, source, 150);
  assert.ok(
    captionMarkup.includes('data-text-slot="referrals.0.stateCaption"'),
  );
  assert.equal(
    captionMarkup.includes('data-text-slot="ledger.waiting.value"'),
    false,
  );
  const isolatedUnsupported = {
    ...CLEAN_STATIONARY_INPUT,
    copy: { ...CLEAN_STATIONARY_INPUT.copy, returned: "Unsupported 界" },
  };
  assert.doesNotThrow(() => {
    return render(PRESET, isolatedUnsupported, classic(), 150);
  });
  assert.throws(() => {
    return renderDirect(PRESET, isolatedUnsupported, source, 150);
  }, /ledger\.returned\.label/);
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
            createElement(ReferralReturnCheckedLabel, {
              slotId: "sceneLabel",
              text: "Drifted live text",
            }),
          ),
        ),
      }),
    );
  }, /invalid-input slotContext/);
});
