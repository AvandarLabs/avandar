import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  MISSED_VISIT_ITEM,
  MISSED_VISIT_OUTCOMES,
  createMissedVisitNeighbor,
  getMissedVisitCalendarBox,
  getMissedVisitClinicDoorBox,
  getMissedVisitNativeLabelRole,
  getMissedVisitOutcomeMarkBox,
  getMissedVisitSlotDiagnostic,
} from "../MissedVisitReconnectTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MissedVisitReconnect.schema";

function _buildRawLabelSlot(
  theme: ResolvedVideoTheme,
  slotId: string,
  text: string,
  x: number,
  y: number,
  obstacles: readonly StockObstacleBox[],
): SingleLineTextSlot {
  const role = getMissedVisitNativeLabelRole(theme);
  const base: SingleLineTextSlot = {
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
  };
  const paint = getStockTextPaint(base);
  const availableBounds = getBoundsClearedOfObstacles({
    bands: paint ? [paint] : [],
    initial: {
      left: STOCK_TEXT_CANVAS.x,
      top: STOCK_TEXT_CANVAS.y,
      right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
      bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
    },
    obstacles,
  });
  return { ...base, availableBounds };
}

function _buildOutcomeCopySlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  outcome: (typeof MISSED_VISIT_OUTCOMES)[number],
  index: number,
  allMarks: readonly StockObstacleBox[],
): WrappedTextSlot {
  const copyBase = getStockLabelSlot(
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
  return {
    ...copyBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(copyBase),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
      },
      obstacles: allMarks,
    }),
    ...getMissedVisitSlotDiagnostic({
      theme,
      shapeNeighbor: createMissedVisitNeighbor(
        `outcomes.${outcome}.mark`,
        "sketch.shape",
      ),
    }),
  };
}

function _buildOutcomeColumnSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  outcome: (typeof MISSED_VISIT_OUTCOMES)[number],
  index: number,
  allMarks: readonly StockObstacleBox[],
): TextSlot[] {
  const count = input.cases.filter((item) => {
    return item.outcome === outcome;
  }).length;
  const upperBoxes: StockObstacleBox[] = [
    getMissedVisitCalendarBox(),
    getMissedVisitClinicDoorBox(),
    ...allMarks,
  ];
  const countSlot: SingleLineTextSlot = {
    ..._buildRawLabelSlot(
      theme,
      `outcomes.${outcome}.count`,
      `${count}/${input.cases.length}`,
      55 + index * 230,
      480,
      upperBoxes,
    ),
    ...getMissedVisitSlotDiagnostic({
      theme,
      shapeNeighbor: createMissedVisitNeighbor(
        `outcomes.${outcome}.mark`,
        "sketch.shape",
      ),
    }),
  };
  return [
    countSlot,
    _buildOutcomeCopySlot(input, theme, outcome, index, allMarks),
  ];
}

function _buildAttemptTotalSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  upperBoxes: readonly StockObstacleBox[],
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
    _buildRawLabelSlot(
      theme,
      "ledger.attemptTotal",
      String(numAttempts),
      900,
      562,
      upperBoxes,
    ),
  ];
}

function _buildBottomLedgerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const upperBoxes: StockObstacleBox[] = [
    getMissedVisitCalendarBox(),
    getMissedVisitClinicDoorBox(),
  ];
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
    _buildRawLabelSlot(
      theme,
      "ledger.groupTotal",
      String(input.cases.length),
      440,
      562,
      upperBoxes,
    ),
    ..._buildAttemptTotalSlots(input, theme, upperBoxes),
  ];
}

/**
 * Declares conditional outcome ledger counts/labels and bottom group/attempt
 * totals for `getMissedVisitReconnectTextSlots`.
 */
export function getMissedVisitLedgerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const outcomeSlots = input.showOutcomeLedger
    ? (() => {
        const allMarks = MISSED_VISIT_OUTCOMES.map((outcome, index) => {
          return getMissedVisitOutcomeMarkBox(outcome, 30 + index * 230, 480);
        });
        return MISSED_VISIT_OUTCOMES.flatMap((outcome, index) => {
          return _buildOutcomeColumnSlots(
            input,
            theme,
            outcome,
            index,
            allMarks,
          );
        });
      })()
    : [];
  return [...outcomeSlots, ..._buildBottomLedgerSlots(input, theme)];
}
