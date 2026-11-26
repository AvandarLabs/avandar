import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";

type ContourSlotLayout = Readonly<{
  slotId: string;
  xMin: number;
  xMax: number;
  y: number;
}>;

const CONTOUR_SLOT_LAYOUTS: readonly ContourSlotLayout[] = [
  { slotId: "boundary.slopeLabel", xMin: 45, xMax: 460, y: 32 },
  { slotId: "boundary.periodLabel", xMin: 500, xMax: 915, y: 32 },
  { slotId: "decision.actorLabel", xMin: 45, xMax: 460, y: 78 },
  { slotId: "decision.actionLabel", xMin: 500, xMax: 915, y: 78 },
  { slotId: "copy.boundary", xMin: 710, xMax: 910, y: 240 },
  { slotId: "intervention.label", xMin: 365, xMax: 905, y: 430 },
  { slotId: "copy.mobilized", xMin: 45, xMax: 310, y: 470 },
  { slotId: "copy.retained", xMin: 345, xMax: 610, y: 470 },
  { slotId: "copy.exported", xMin: 645, xMax: 910, y: 470 },
  { slotId: "sediment.mobilizedValue", xMin: 45, xMax: 310, y: 520 },
  { slotId: "sediment.retainedValue", xMin: 345, xMax: 610, y: 520 },
  { slotId: "sediment.exportedValue", xMin: 645, xMax: 910, y: 520 },
  { slotId: "sediment.balance", xMin: 45, xMax: 905, y: 560 },
  { slotId: "copy.disclaimer", xMin: 45, xMax: 905, y: 590 },
];

function _doHorizontalSpansOverlap(
  first: ContourSlotLayout,
  second: ContourSlotLayout,
): boolean {
  return first.xMin < second.xMax && second.xMin < first.xMax;
}

function _createNeighborsForSlot(
  slot: ContourSlotLayout,
  allSlots: readonly ContourSlotLayout[],
): StockTextNeighbors {
  const above = allSlots
    .filter((other) => {
      return other.y < slot.y && _doHorizontalSpansOverlap(slot, other);
    })
    .map((other) => {
      return other.slotId;
    });
  const below = allSlots
    .filter((other) => {
      return other.y > slot.y && _doHorizontalSpansOverlap(slot, other);
    })
    .map((other) => {
      return other.slotId;
    });
  const left = allSlots
    .filter((other) => {
      return other.y === slot.y && other.xMax <= slot.xMin;
    })
    .map((other) => {
      return other.slotId;
    });
  const right = allSlots
    .filter((other) => {
      return other.y === slot.y && other.xMin >= slot.xMax;
    })
    .map((other) => {
      return other.slotId;
    });
  return {
    slotId: slot.slotId,
    ...(above.length > 0 ? { above } : {}),
    ...(below.length > 0 ? { below } : {}),
    ...(left.length > 0 ? { left } : {}),
    ...(right.length > 0 ? { right } : {}),
  };
}

/**
 * Declares symmetric transitive directional neighbors across all fourteen
 * Contour Sediment Retention labels for both non-empty and whitespace peers.
 */
export function getContourClearanceRelations(): StockTextNeighbors[] {
  return CONTOUR_SLOT_LAYOUTS.map((slot) => {
    return _createNeighborsForSlot(slot, CONTOUR_SLOT_LAYOUTS);
  });
}
