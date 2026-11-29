import { prop } from "@avandar/utils";
import {
  getHabitatSlotSpecs,
  type HabitatSlotSpec,
} from "./getHabitatSlotSpecs";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../HabitatCorridorReconnection.schema";

type NamedHabitatSpec = Readonly<{
  slotId: string;
  x: number;
  y: number;
  width: number;
}>;

const SAME_BAND_DELTA_Y = 20;
const ADJACENT_BAND_DELTA_Y = 24;

function _doRangesOverlap(
  firstMin: number,
  firstMax: number,
  secondMin: number,
  secondMax: number,
): boolean {
  return firstMin < secondMax && secondMin < firstMax;
}

function _isHorizontalPeer(
  first: NamedHabitatSpec,
  second: NamedHabitatSpec,
): boolean {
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
  return deltaY <= ADJACENT_BAND_DELTA_Y && !overlapX;
}

function _isVerticalPeer(
  first: NamedHabitatSpec,
  second: NamedHabitatSpec,
): boolean {
  const deltaY = Math.abs(first.y - second.y);
  if (deltaY < SAME_BAND_DELTA_Y) {
    return false;
  }
  return _doRangesOverlap(
    first.x,
    first.x + first.width,
    second.x,
    second.x + second.width,
  );
}

function _selectPeerIds(
  entry: NamedHabitatSpec,
  allEntries: readonly NamedHabitatSpec[],
  predicate: (other: NamedHabitatSpec) => boolean,
): string[] {
  return allEntries
    .filter((other) => {
      return other.slotId !== entry.slotId && predicate(other);
    })
    .map(prop("slotId"));
}

function _createRelationForSlot(
  entry: NamedHabitatSpec,
  allEntries: readonly NamedHabitatSpec[],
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

function _toNamedSpec(spec: HabitatSlotSpec): NamedHabitatSpec {
  return {
    slotId: spec.fieldPath.join("."),
    x: spec.x,
    y: spec.y,
    width: spec.width,
  };
}

/**
 * Declares symmetric, transitive clearance relations among all mounted
 * `habitat-corridor-reconnection` slots across empty or whitespace peers.
 */
export function getHabitatClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const entries = getHabitatSlotSpecs(input).map(_toNamedSpec);
  return entries.map((entry) => {
    return _createRelationForSlot(entry, entries);
  });
}
