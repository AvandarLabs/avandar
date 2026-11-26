/** Referral Consent Withdrawal face, corner, stroke, and clearance bounds. */

import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_INPUT,
  fixtures,
} from "../presets/ReferralConsentWithdrawal/ReferralConsentWithdrawal.fixtures";
import { ConsentReturnBallotShelfFixtures } from "./ConsentReturnBallotShelfFixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { StockTextRectangle } from "../contracts/stockTextLayout/stockTextLayout.types";

const { patchDataText, patchTheme, report, slots } =
  ConsentReturnBallotShelfFixtures;
const PRESET = "referral-consent-withdrawal";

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

function _patchCornerScale(cornerScale: number): VideoThemeSource {
  return patchTheme({
    font: "inter",
    patch: {
      other: {
        video: {
          atomic: { multiplier: { selectedCorner: cornerScale } },
          semantic: {
            corner: { scale: "$atomic.multiplier.selectedCorner" },
          },
        },
      },
    },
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
  assert.ok(
    inter.issues.some((issue) => {
      return (
        issue.slotId === "permissions.0.status" &&
        issue.reason === "line-overflow"
      );
    }),
  );
});

test("referral-consent-withdrawal tightens history record bounds for rounded corners and worker stroke", () => {
  const squareRecord = _getBounds(
    DEFAULT_INPUT,
    _patchCornerScale(0),
    "priorRecords.0.recipient",
  );
  const roundedRecord = _getBounds(
    DEFAULT_INPUT,
    _patchCornerScale(3),
    "priorRecords.0.recipient",
  );
  assert.ok(roundedRecord.x > squareRecord.x);
  const wrappedWorker = {
    ...fixtures[1].input,
    people: { participant: "P", worker: "WWWWWWWWWW WWWWWWWWWW" },
  };
  const lightBounds = _getBounds(
    wrappedWorker,
    _patchStrokeScale(1),
    "people.worker",
  );
  const heavyBounds = _getBounds(
    wrappedWorker,
    _patchStrokeScale(3),
    "people.worker",
  );
  assert.ok(
    heavyBounds.y + heavyBounds.height < lightBounds.y + lightBounds.height,
  );
});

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

test("referral-consent-withdrawal skips whitespace purpose transitively to peer status", () => {
  const tightStyle = patchDataText({
    font: "inter",
    lineHeight: 3.5,
    weight: 700,
    letterSpacing: 0.4,
  });
  const withStatusInput = {
    ...WHITESPACE_PURPOSE_BASE,
    labels: {
      ...WHITESPACE_PURPOSE_BASE.labels,
      permitted: "Ok",
      withdrawn: "Ok",
      held: "Ok",
    },
  };
  const openRecipient = _getBounds(
    WHITESPACE_PURPOSE_BASE,
    tightStyle,
    "permissions.0.recipient",
  );
  const peerRecipient = _getBounds(
    withStatusInput,
    tightStyle,
    "permissions.0.recipient",
  );
  assert.ok(
    peerRecipient.y + peerRecipient.height <
      openRecipient.y + openRecipient.height,
  );
});

test("referral-consent-withdrawal enforces two-sided symmetric contact card clearance", () => {
  const tightStyle = patchDataText({
    font: "inter",
    lineHeight: 3.5,
    weight: 700,
    letterSpacing: 0.4,
  });
  const withStatusInput = {
    ...WHITESPACE_PURPOSE_BASE,
    labels: {
      ...WHITESPACE_PURPOSE_BASE.labels,
      permitted: "Ok",
      withdrawn: "Ok",
      held: "Ok",
    },
  };
  assert.equal(report(PRESET, WHITESPACE_PURPOSE_BASE, tightStyle).ok, true);
  const collidingPair = report(PRESET, withStatusInput, tightStyle);
  assert.equal(collidingPair.ok, false);
  assert.ok(
    collidingPair.issues.some((issue) => {
      return (
        issue.slotId === "plannedContacts.0.label" &&
        issue.reason === "height-overflow"
      );
    }),
  );
  assert.ok(
    collidingPair.issues.some((issue) => {
      return (
        issue.slotId === "plannedContacts.0.status" &&
        issue.reason === "height-overflow"
      );
    }),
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
      checked.issues.filter((issue) => {
        return issue.reason === "invalid-input";
      }),
      [],
    );
  });
});
