import { prop } from "@avandar/utils";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";

type SlotBox = Readonly<{
  slotId: string;
  x: number;
  y: number;
  width: number;
}>;

const SAME_BAND_DELTA_Y = 20;
const HEADER_BAND_DELTA_Y = 28;

function _doRangesOverlap(
  firstMin: number,
  firstMax: number,
  secondMin: number,
  secondMax: number,
): boolean {
  return firstMin < secondMax && secondMin < firstMax;
}

function _isVerticalPeer(first: SlotBox, second: SlotBox): boolean {
  return (
    first.y !== second.y &&
    _doRangesOverlap(
      first.x,
      first.x + first.width,
      second.x,
      second.x + second.width,
    )
  );
}

function _isHorizontalPeer(first: SlotBox, second: SlotBox): boolean {
  const deltaY = Math.abs(first.y - second.y);
  if (deltaY < SAME_BAND_DELTA_Y) {
    return true;
  }
  const overlapX = _doRangesOverlap(
    first.x,
    first.x + first.width,
    second.x,
    second.x + second.width,
  );
  return deltaY <= HEADER_BAND_DELTA_Y && !overlapX;
}

function _selectPeerIds(
  entry: SlotBox,
  allEntries: readonly SlotBox[],
  predicate: (other: SlotBox) => boolean,
): string[] {
  return allEntries
    .filter((other) => {
      return other.slotId !== entry.slotId && predicate(other);
    })
    .map(prop("slotId"));
}

function _createRelationForSlot(
  entry: SlotBox,
  allEntries: readonly SlotBox[],
): StockTextNeighbors {
  const above = _selectPeerIds(entry, allEntries, (other) => {
    return _isVerticalPeer(entry, other) && other.y < entry.y;
  });
  const below = _selectPeerIds(entry, allEntries, (other) => {
    return _isVerticalPeer(entry, other) && other.y > entry.y;
  });
  const left = _selectPeerIds(entry, allEntries, (other) => {
    return _isHorizontalPeer(entry, other) && other.x < entry.x;
  });
  const right = _selectPeerIds(entry, allEntries, (other) => {
    return _isHorizontalPeer(entry, other) && other.x > entry.x;
  });
  return {
    slotId: entry.slotId,
    ...(above.length > 0 ? { above } : {}),
    ...(below.length > 0 ? { below } : {}),
    ...(left.length > 0 ? { left } : {}),
    ...(right.length > 0 ? { right } : {}),
  };
}

/**
 * Declares symmetric, transitive text-to-text clearance relations across all
 * `location-uncertainty-boundary` slots for every valid district and row count.
 */
export function getLocationClearanceRelations(
  slots: readonly TextSlot[],
): StockTextNeighbors[] {
  const boxes: readonly SlotBox[] = slots.map((slot) => {
    return {
      slotId: slot.slotId,
      x: slot.x,
      y: slot.y,
      width: slot.width ?? 0,
    };
  });
  return boxes.map((box) => {
    return _createRelationForSlot(box, boxes);
  });
}
