import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  MISSED_VISIT_ITEM,
  MISSED_VISIT_OUTCOMES,
  getMissedVisitNativeLabelRole,
} from "../MissedVisitReconnectTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MissedVisitReconnect.schema";

function _createRawLabelSlot(
  theme: ResolvedVideoTheme,
  slotId: string,
  text: string,
  x: number,
  y: number,
): SingleLineTextSlot {
  const role = getMissedVisitNativeLabelRole(theme);
  return {
    item: MISSED_VISIT_ITEM,
    slotId,
    fieldPath: ["cases"],
    tokenPath: "text.graphic.label",
    text,
    role,
    fontSize: role.fontSize,
    x,
    y,
    width: STOCK_TEXT_CANVAS.width - x,
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _createOutcomeCopySlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  outcome: (typeof MISSED_VISIT_OUTCOMES)[number],
  index: number,
): WrappedTextSlot {
  return getStockLabelSlot(
    theme,
    MISSED_VISIT_ITEM,
    ["copy", outcome],
    input.copy[outcome],
    22 + index * 230,
    505,
    215,
    12,
    4,
  );
}

function _createOutcomeColumnSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  outcome: (typeof MISSED_VISIT_OUTCOMES)[number],
  index: number,
): TextSlot[] {
  const count = input.cases.filter((item) => {
    return item.outcome === outcome;
  }).length;
  return [
    _createRawLabelSlot(
      theme,
      `outcomes.${outcome}.count`,
      `${count}/${input.cases.length}`,
      55 + index * 230,
      480,
    ),
    _createOutcomeCopySlot(input, theme, outcome, index),
  ];
}

function _createAttemptTotalSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  if (!input.showAttemptCount) {
    return [];
  }
  const numAttempts = input.cases.reduce((sum, item) => {
    return sum + item.attempts;
  }, 0);
  return [
    getStockLabelSlot(
      theme,
      MISSED_VISIT_ITEM,
      ["copy", "attempts"],
      input.copy.attempts,
      510,
      562,
      360,
      12,
      3,
    ),
    _createRawLabelSlot(
      theme,
      "ledger.attemptTotal",
      String(numAttempts),
      900,
      562,
    ),
  ];
}

function _createBottomLedgerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  return [
    getStockLabelSlot(
      theme,
      MISSED_VISIT_ITEM,
      ["copy", "group"],
      input.copy.group,
      32,
      562,
      400,
      12,
      3,
    ),
    _createRawLabelSlot(
      theme,
      "ledger.groupTotal",
      String(input.cases.length),
      440,
      562,
    ),
    ..._createAttemptTotalSlots(input, theme),
  ];
}

/**
 * Declares conditional outcome ledger counts/labels and bottom group/attempt
 * totals before directional text-to-text and obstacle clearance.
 */
export function getMissedVisitLedgerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const outcomeSlots = input.showOutcomeLedger
    ? MISSED_VISIT_OUTCOMES.flatMap((outcome, index) => {
        return _createOutcomeColumnSlots(input, theme, outcome, index);
      })
    : [];
  return [...outcomeSlots, ..._createBottomLedgerSlots(input, theme)];
}
