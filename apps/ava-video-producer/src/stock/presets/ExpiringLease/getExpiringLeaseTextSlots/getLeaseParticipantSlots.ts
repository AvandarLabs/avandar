import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  createLeaseNeighbor,
  EXPIRING_LEASE_ITEM,
  getLeaseCircleClearedBounds,
  getLeaseSlotDiagnostic,
  type LeaseCircleObstacle,
} from "../ExpiringLeaseTextGeometry";
import { getSocketPointFromIndex } from "../getSocketPointFromIndex";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ExpiringLease.schema";

function _createParticipantSlot(
  label: string,
  index: number,
  numParticipants: number,
  theme: ResolvedVideoTheme,
  circles: readonly LeaseCircleObstacle[],
): WrappedTextSlot {
  const point = getSocketPointFromIndex({ index, numParticipants });
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      EXPIRING_LEASE_ITEM,
      ["participants", index, "label"],
      label,
      point.x,
      100,
      170,
      12,
      3,
    ),
    anchor: "middle",
  };
  const diagnostic = getLeaseSlotDiagnostic({
    theme,
    shapeNeighbor: createLeaseNeighbor(
      `participants.${index}.socket`,
      "sketch.shape",
    ),
    motionNeighbor: createLeaseNeighbor(
      "permissionToken",
      "motion.travel.easing",
    ),
  });
  return {
    ...base,
    availableBounds: getLeaseCircleClearedBounds(
      base,
      STOCK_TEXT_CANVAS,
      circles,
    ),
    ...diagnostic,
  };
}

/**
 * Declares participant socket label slots for `getExpiringLeaseTextSlots`.
 */
export function getLeaseParticipantSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  circles: readonly LeaseCircleObstacle[],
): WrappedTextSlot[] {
  return input.participants.map((participant, index) => {
    return _createParticipantSlot(
      participant.label,
      index,
      input.participants.length,
      theme,
      circles,
    );
  });
}
