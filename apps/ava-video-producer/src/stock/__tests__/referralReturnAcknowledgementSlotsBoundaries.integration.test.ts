/** Referral Return Acknowledgement face, marker, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { getReturnClearanceRelations } from "../presets/ReferralReturnAcknowledgement/getReferralReturnAcknowledgementTextSlots/getReturnClearanceRelations";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ReferralReturnAcknowledgement/ReferralReturnAcknowledgement.fixtures";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../primitives/stockTextSlots";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextFitReport,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";

const { patchDataText, patchTheme, report, slots } =
  ConsentReturnBallotShelfFixtures;
const PRESET = "referral-return-acknowledgement";

const REFERRING_CLEARANCE_BASE = {
  ...fixtures[1].input,
  services: { referring: "W".repeat(24), receiving: "Service" },
  referrals: [
    { id: "r1", personLabel: " ", attended: false, acknowledged: false },
  ],
};

function _getBounds(
  input: unknown,
  source: VideoThemeSource,
  slotId: string,
): StockTextRectangle {
  const slot = slots(PRESET, input, source).find((candidate) => {
    return candidate.slotId === slotId;
  });
  assert.ok(slot?.availableBounds, slotId);
  return slot.availableBounds;
}

function _hasIssue(
  checked: Readonly<TextFitReport>,
  slotId: string,
  reason: string,
): boolean {
  return checked.issues.some((issue) => {
    return issue.slotId === slotId && issue.reason === reason;
  });
}

function _patchExtremeOverflowTheme(): VideoThemeSource {
  return patchTheme({
    font: "inter",
    lineHeight: 5,
    patch: {
      lineHeights: { selected: "5" },
      other: {
        video: {
          atomic: {
            letterSpacing: { selected: 0.4 },
            strokeWidth: { extreme: 12 },
            multiplier: { extreme: 3 },
          },
          semantic: {
            stroke: {
              default: "$atomic.strokeWidth.extreme",
              emphasis: "$atomic.strokeWidth.extreme",
              scale: "$atomic.multiplier.extreme",
            },
            corner: { scale: "$atomic.multiplier.extreme" },
            text: {
              graphic: {
                data: {
                  family: "$atomic.fontFamily.selected",
                  size: "$fontSizes.3xs",
                  weight: "$atomic.fontWeight.bold",
                  lineHeight: "$lineHeights.selected",
                  letterSpacing: "$atomic.letterSpacing.selected",
                  stroke: "$atomic.strokeWidth.extreme",
                  color: "$color.text",
                },
              },
            },
          },
        },
      },
    },
  });
}

function _checkWhitespaceLedgerCollision(
  pairedInput: (typeof fixtures)[number]["input"],
  ledgerSource: VideoThemeSource,
): TextFitReport {
  const collidingSlots: TextSlot[] = slots(
    PRESET,
    pairedInput,
    ledgerSource,
  ).map((slot) => {
    return {
      ...slot,
      x: slot.slotId === "ledger.closed.label" ? 52 : slot.x,
      availableBounds: STOCK_TEXT_CANVAS,
    };
  });
  return getTextFitReportFromContent({
    item: PRESET,
    revision: 0,
    slots: withStockTextClearance(
      collidingSlots,
      getReturnClearanceRelations(pairedInput),
    ),
  });
}

test("referral-return-acknowledgement separates faces on referring service wrap height", () => {
  const input = {
    ...fixtures[1].input,
    services: { referring: "W".repeat(24), receiving: "Receiving" },
  };
  const mono = report(
    PRESET,
    input,
    patchDataText({
      font: "jetbrainsMono",
      weight: 700,
      letterSpacing: 0.35,
      lineHeight: 1.7,
    }),
  );
  const inter = report(
    PRESET,
    input,
    patchDataText({
      font: "inter",
      weight: 700,
      letterSpacing: 0.35,
      lineHeight: 1.7,
    }),
  );
  assert.equal(mono.ok, true);
  assert.equal(inter.ok, false);
  assert.ok(_hasIssue(inter, "services.referring", "height-overflow"));
});

test("referral-return-acknowledgement detects attended person label crossing state marker", () => {
  const source = patchDataText({ font: "figtreeStudio", weight: 400 });
  const waiting = report(
    PRESET,
    {
      ...fixtures[1].input,
      referrals: [
        {
          id: "r1",
          personLabel: "Person A",
          attended: false,
          acknowledged: false,
        },
      ],
    },
    source,
  );
  const attended = report(
    PRESET,
    {
      ...fixtures[1].input,
      referrals: [
        {
          id: "r1",
          personLabel: "Person A",
          attended: true,
          acknowledged: false,
        },
      ],
    },
    source,
  );
  assert.equal(waiting.ok, true);
  assert.equal(attended.ok, false);
  assert.ok(_hasIssue(attended, "referrals.0.personLabel", "height-overflow"));
});

test("referral-return-acknowledgement enforces two-sided referring-to-person clearance", () => {
  const stroked = patchDataText({
    font: "inter",
    lineHeight: 1.5,
    weight: 700,
    letterSpacing: 0.25,
    strokeWidth: 8,
  });
  const collidingInput = {
    ...REFERRING_CLEARANCE_BASE,
    referrals: [
      {
        id: "r1",
        personLabel: "Person A",
        attended: false,
        acknowledged: false,
      },
    ],
  };
  assert.equal(report(PRESET, REFERRING_CLEARANCE_BASE, stroked).ok, true);
  const collidingPair = report(PRESET, collidingInput, stroked);
  assert.equal(collidingPair.ok, false);
  assert.ok(_hasIssue(collidingPair, "services.referring", "height-overflow"));
  assert.ok(
    _hasIssue(collidingPair, "referrals.0.personLabel", "height-overflow"),
  );
});

test("referral-return-acknowledgement skips whitespace ledger peer transitively across both peers", () => {
  const ledgerSource = patchDataText({ font: "inter", weight: 400 });
  const pairedInput = {
    ...fixtures[1].input,
    copy: { ...fixtures[1].input.copy, attendedOpen: " " },
  };
  const openWaiting = _getBounds(
    { ...pairedInput, copy: { ...pairedInput.copy, closed: " " } },
    ledgerSource,
    "ledger.waiting.label",
  );
  const openClosed = _getBounds(
    { ...pairedInput, copy: { ...pairedInput.copy, waiting: " " } },
    ledgerSource,
    "ledger.closed.label",
  );
  const pairedWaiting = _getBounds(
    pairedInput,
    ledgerSource,
    "ledger.waiting.label",
  );
  const pairedClosed = _getBounds(
    pairedInput,
    ledgerSource,
    "ledger.closed.label",
  );
  assert.equal(report(PRESET, pairedInput, ledgerSource).ok, true);
  assert.ok(
    pairedWaiting.x + pairedWaiting.width < openWaiting.x + openWaiting.width,
  );
  assert.ok(pairedClosed.x > openClosed.x && pairedClosed.x < 195);
  const colliding = _checkWhitespaceLedgerCollision(pairedInput, ledgerSource);
  assert.equal(colliding.ok, false);
  assert.ok(_hasIssue(colliding, "ledger.waiting.label", "word-overflow"));
  assert.ok(_hasIssue(colliding, "ledger.closed.label", "word-overflow"));
});

test("referral-return-acknowledgement clamps extreme post-clearance bounds without invalid-input", () => {
  const extremeSource = _patchExtremeOverflowTheme();
  [
    DEFAULT_INPUT,
    fixtures[1].input,
    fixtures[2].input,
    fixtures[4].input,
  ].forEach((input) => {
    const declared = slots(PRESET, input, extremeSource);
    assert.ok(
      declared.every((slot) => {
        return (
          slot.availableBounds === undefined ||
          (slot.availableBounds.width >= 0.01 &&
            slot.availableBounds.height >= 0.01)
        );
      }),
    );
    const checked = report(PRESET, input, extremeSource);
    assert.equal(checked.ok, false);
    assert.deepEqual(
      checked.issues.filter(propEq("reason", "invalid-input")),
      [],
    );
  });
});
