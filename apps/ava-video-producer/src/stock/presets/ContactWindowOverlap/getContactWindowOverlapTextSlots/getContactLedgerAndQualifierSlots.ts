import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  getStockRawSlot,
  getStockTextPaint,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  CONTACT_OVERLAP_ITEM,
  createContactNeighbor,
  getContactOverlapCounts,
  getContactSlotDiagnostic,
} from "../ContactWindowOverlapTextGeometry";
import {
  getContactRibbonObstacles,
  getContactStencilObstacles,
} from "./getContactObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { ContactSlotContext } from "./getContactSettingAndAxisSlots";

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

const LEDGER_KEYS = ["overlap", "none", "unknown"] as const;

function _buildLedgerCountSlot(
  context: Readonly<ContactSlotContext>,
  index: number,
  count: number,
  obstacles: readonly StockObstacleBox[],
): SingleLineTextSlot {
  const { input, theme } = context;
  const base = getStockRawSlot(theme, {
    item: CONTACT_OVERLAP_ITEM,
    slotId: `ledger.${index}.count`,
    fieldPath: ["records"],
    text: `${count}/${input.records.length}`,
    x: 32 + index * 305,
    y: 490,
    width: 280,
    anchor: "start",
    roleName: "body",
    nativeAttributes: true,
  });
  const paint = getStockTextPaint(base);
  const cleared = getBoundsClearedOfObstacles({
    bands: paint ? [paint] : [],
    initial: CANVAS_EDGES,
    obstacles,
  });
  return {
    ...base,
    width: cleared.width,
    availableBounds: cleared,
    ...getContactSlotDiagnostic({
      theme,
      boxNeighbor: createContactNeighbor("window.stencil", "sketch.box"),
      motionKinds: ["reveal", "travel"],
      motionNeighbor: createContactNeighbor(
        `ledger.${index}.count`,
        "motion.reveal.easing",
      ),
    }),
  };
}

function _buildLedgerLabelSlot(
  context: Readonly<ContactSlotContext>,
  key: (typeof LEDGER_KEYS)[number],
  index: number,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const { input, theme } = context;
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CONTACT_OVERLAP_ITEM,
      ["copy", key],
      input.copy[key],
      32 + index * 305,
      520,
      280,
      12,
      3,
    ),
    slotId: `ledger.${index}.label`,
  };
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getContactSlotDiagnostic({
      theme,
      motionKinds: ["reveal"],
      motionNeighbor: createContactNeighbor(
        `ledger.${index}.label`,
        "motion.reveal.easing",
      ),
    }),
  };
}

function _buildQualifierSlot(
  theme: ResolvedVideoTheme,
  text: string,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      CONTACT_OVERLAP_ITEM,
      ["copy", "qualifier"],
      text,
      32,
      585,
      890,
      12,
      1,
    ),
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

/** Declares ledger count/label slots and the bottom qualifier slot. */
export function getContactLedgerAndQualifierSlots(
  context: Readonly<ContactSlotContext>,
): TextSlot[] {
  const { input, theme, metrics, timeline } = context;
  const ledgerPoses = timeline.filter((pose) => {
    return pose.ledgerVisible;
  });
  const counts = getContactOverlapCounts(input);
  const ledgerObstacles = [
    ...getContactStencilObstacles(metrics, ledgerPoses),
    ...getContactRibbonObstacles(input, metrics),
  ];
  const ledgerSlots: TextSlot[] =
    ledgerPoses.length > 0
      ? LEDGER_KEYS.flatMap((key, index) => {
          const countSlot = input.showOverlapFractions
            ? [
                _buildLedgerCountSlot(
                  context,
                  index,
                  counts[index],
                  ledgerObstacles,
                ),
              ]
            : [];
          return [
            _buildLedgerLabelSlot(context, key, index, ledgerObstacles),
            ...countSlot,
          ];
        })
      : [];
  return [...ledgerSlots, _buildQualifierSlot(theme, input.copy.qualifier)];
}
