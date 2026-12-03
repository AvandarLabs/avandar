import { prop } from "@avandar/utils";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";

type SlotBox = Readonly<{
  slotId: string;
  x: number;
  y: number;
  width: number;
}>;

const SAME_ROW_DELTA_Y = 20;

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
    Math.abs(first.y - second.y) >= SAME_ROW_DELTA_Y &&
    _doRangesOverlap(
      first.x,
      first.x + first.width,
      second.x,
      second.x + second.width,
    )
  );
}

function _isHorizontalPeer(first: SlotBox, second: SlotBox): boolean {
  return Math.abs(first.y - second.y) < SAME_ROW_DELTA_Y;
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
 * legend, people, and in-bubble slots of `interpreted-case-dialogue`.
 */
export function getDialogueClearanceRelations(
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
