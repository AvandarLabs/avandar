/** Referral Consent Withdrawal face, corner, stroke, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { getConsentClearanceRelations } from "../presets/ReferralConsentWithdrawal/getReferralConsentWithdrawalTextSlots/getConsentClearanceRelations";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ReferralConsentWithdrawal/ReferralConsentWithdrawal.fixtures";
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
const PRESET = "referral-consent-withdrawal";

const WHITESPACE_PURPOSE_BASE = {
  ...fixtures[1].input,
  showPurpose: true,
  people: { participant: "P", worker: "W" },
  labels: {
    permitted: "",
    withdrawn: "",
    held: "",
    history: "",
    example: "Ex",
  },
  permissions: [
    { id: "p1", recipient: "Clinic", purpose: " ", withdrawn: true },
  ],
  plannedContacts: [{ id: "c1", permissionId: "p1", label: "W".repeat(26) }],
};

const WITH_STATUS_LABELS = {
  ...WHITESPACE_PURPOSE_BASE.labels,
  permitted: "Ok",
  withdrawn: "Ok",
  held: "Ok",
};

const TIGHT_STYLE = patchDataText({
  font: "inter",
  lineHeight: 3.5,
  weight: 700,
  letterSpacing: 0.4,
});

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

function _patchStrokeScale(strokeScale: number): VideoThemeSource {
  return patchTheme({
    font: "inter",
    lineHeight: 1.75,
    patch: {
      other: {
        video: {
          atomic: {
            multiplier: { selectedStroke: strokeScale },
            strokeWidth: { heavyStroke: 12 },
          },
          semantic: {
            stroke: {
              heavy: "$atomic.strokeWidth.heavyStroke",
              scale: "$atomic.multiplier.selectedStroke",
            },
          },
        },
      },
    },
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
              heavy: "$atomic.strokeWidth.extreme",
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

function _checkWhitespacePurposeCollision(
  pairedInput: typeof WHITESPACE_PURPOSE_BASE,
): TextFitReport {
  const peerSlots: TextSlot[] = slots(PRESET, pairedInput, TIGHT_STYLE).map(
    (slot) => {
      return {
        ...slot,
        y: slot.slotId === "permissions.0.status" ? 210 : slot.y,
        availableBounds: STOCK_TEXT_CANVAS,
      };
    },
  );
  return getTextFitReportFromContent({
    item: PRESET,
    revision: 0,
    slots: withStockTextClearance(
      peerSlots,
      getConsentClearanceRelations(pairedInput),
    ),
  });
}

test("referral-consent-withdrawal separates faces on the same permission status width", () => {
  const input = {
    ...fixtures[1].input,
    labels: {
      ...fixtures[1].input.labels,
      permitted: "W".repeat(30),
      withdrawn: "W".repeat(10),
      held: "W".repeat(10),
    },
  };
  const figtree = report(
    PRESET,
    input,
    patchDataText({ font: "figtreeStudio", weight: 400, letterSpacing: 0.25 }),
  );
  const inter = report(
    PRESET,
    input,
    patchDataText({ font: "inter", weight: 400, letterSpacing: 0.25 }),
  );
  assert.equal(figtree.ok, true);
  assert.equal(inter.ok, false);
  assert.ok(_hasIssue(inter, "permissions.0.status", "line-overflow"));
});

test("referral-consent-withdrawal tightens history record bounds for rounded corners and worker stroke", () => {
  const [squareRecord, roundedRecord] = [0, 3].map((scale) => {
    return _getBounds(
      DEFAULT_INPUT,
      patchTheme({
        font: "inter",
        patch: {
          other: {
            video: {
              atomic: { multiplier: { selected: scale } },
              semantic: { corner: { scale: "$atomic.multiplier.selected" } },
            },
          },
        },
      }),
      "priorRecords.0.recipient",
    );
  });
  assert.ok(roundedRecord.x > squareRecord.x);
  const wrappedWorker = {
    ...fixtures[1].input,
    people: { participant: "P", worker: "WWWWWWWWWW WWWWWWWWWW" },
  };
  const [light, heavy] = [1, 3].map((scale) => {
    return _getBounds(wrappedWorker, _patchStrokeScale(scale), "people.worker");
  });
  assert.ok(heavy.y + heavy.height < light.y + light.height);
});

test("referral-consent-withdrawal skips whitespace purpose transitively across both peers", () => {
  const pairedInput = {
    ...WHITESPACE_PURPOSE_BASE,
    labels: WITH_STATUS_LABELS,
    plannedContacts: [{ id: "c1", permissionId: "p1", label: "Ok" }],
  };
  const blankRecipientInput = {
    ...pairedInput,
    permissions: [{ id: "p1", recipient: "", purpose: " ", withdrawn: true }],
  };
  const [openRecipient, pairedRecipient] = [
    WHITESPACE_PURPOSE_BASE,
    pairedInput,
  ].map((input) => {
    return _getBounds(input, TIGHT_STYLE, "permissions.0.recipient");
  });
  const [openStatus, pairedStatus] = [blankRecipientInput, pairedInput].map(
    (input) => {
      return _getBounds(input, TIGHT_STYLE, "permissions.0.status");
    },
  );
  assert.equal(report(PRESET, pairedInput, TIGHT_STYLE).ok, true);
  assert.ok(
    pairedRecipient.y + pairedRecipient.height <
      openRecipient.y + openRecipient.height && pairedStatus.y > openStatus.y,
  );
  const colliding = _checkWhitespacePurposeCollision(pairedInput);
  assert.equal(colliding.ok, false);
  assert.ok(_hasIssue(colliding, "permissions.0.recipient", "height-overflow"));
  assert.ok(_hasIssue(colliding, "permissions.0.status", "height-overflow"));
});

test("referral-consent-withdrawal enforces two-sided symmetric contact card clearance", () => {
  const withStatusInput = {
    ...WHITESPACE_PURPOSE_BASE,
    labels: WITH_STATUS_LABELS,
  };
  assert.equal(report(PRESET, WHITESPACE_PURPOSE_BASE, TIGHT_STYLE).ok, true);
  const collidingPair = report(PRESET, withStatusInput, TIGHT_STYLE);
  assert.equal(collidingPair.ok, false);
  assert.ok(
    _hasIssue(collidingPair, "plannedContacts.0.label", "height-overflow"),
  );
  assert.ok(
    _hasIssue(collidingPair, "plannedContacts.0.status", "height-overflow"),
  );
});

test("referral-consent-withdrawal clamps extreme post-clearance bounds without invalid-input", () => {
  const extremeSource = _patchExtremeOverflowTheme();
  [DEFAULT_INPUT, fixtures[2].input].forEach((input) => {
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
