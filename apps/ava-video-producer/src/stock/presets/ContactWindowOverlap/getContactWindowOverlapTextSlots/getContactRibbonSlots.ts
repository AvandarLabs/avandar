import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  CONTACT_OVERLAP_ITEM,
  createContactNeighbor,
  getContactSlotDiagnostic,
} from "../ContactWindowOverlapTextGeometry";
import {
  getContactAxisLineObstacle,
  getContactRibbonObstacles,
  getContactStencilObstacles,
} from "./getContactObstacles";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ContactWindowOverlap.schema";
import type { ContactSlotContext } from "./getContactSettingAndAxisSlots";

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

function _buildRibbonSlot(
  context: Readonly<ContactSlotContext>,
  record: Readonly<Input["records"][number]>,
  index: number,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const base = getStockLabelSlot(
    context.theme,
    CONTACT_OVERLAP_ITEM,
    ["records", index, "label"],
    record.label,
    70,
    215 + index * 45 - 3,
    195,
    12,
    3,
  );
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getContactSlotDiagnostic({
      theme: context.theme,
      shapeNeighbor:
        index === 0 || record.start === null
          ? createContactNeighbor("axis.line", "sketch.shape")
          : undefined,
      motionKinds: ["reveal"],
      motionNeighbor: createContactNeighbor(
        `records.${index}.ribbon`,
        "motion.reveal.easing",
      ),
    }),
  };
}

/** Declares visible presence-ribbon label slots for contact overlap. */
export function getContactRibbonSlots(
  context: Readonly<ContactSlotContext>,
): WrappedTextSlot[] {
  const { input, metrics, timeline } = context;
  const obstacles = [
    getContactAxisLineObstacle(),
    ...getContactRibbonObstacles(input, metrics),
    ...getContactStencilObstacles(metrics, timeline),
  ];
  return input.records.flatMap((record, index) => {
    const visible = timeline.some((pose) => {
      return pose.ribbonVisible[index];
    });
    return visible ? [_buildRibbonSlot(context, record, index, obstacles)] : [];
  });
}
