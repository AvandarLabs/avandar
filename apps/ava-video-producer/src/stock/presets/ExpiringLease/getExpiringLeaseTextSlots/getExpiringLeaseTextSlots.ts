import {
  getStockTextPaint,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  getLeaseSceneObstacles,
  getLeaseThemeMetrics,
} from "../ExpiringLeaseTextGeometry";
import { getLeaseCaptionSlots } from "./getLeaseCaptionSlots";
import { getLeaseParticipantSlots } from "./getLeaseParticipantSlots";
import type { TextBounds } from "../../../../textMetrics/textMetrics.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "../ExpiringLease.schema";

function _overlapsHorizontally(
  first: TextBounds | null,
  second: TextBounds | null,
): boolean {
  if (!first || !second) {
    return false;
  }
  return first.xMin < second.xMax && first.xMax > second.xMin;
}

function _buildParticipantRelations(
  participantIds: readonly string[],
  paints: ReadonlyMap<string, TextBounds | null>,
  showLifetime: boolean,
): StockTextNeighbors[] {
  const lifetimeIds = showLifetime ? ["lifetime.value", "lifetime.unit"] : [];
  return participantIds.map((id, index) => {
    const paint = paints.get(id) ?? null;
    const belowLifetime = lifetimeIds.filter((lifetimeId) => {
      return _overlapsHorizontally(paint, paints.get(lifetimeId) ?? null);
    });
    return {
      slotId: id,
      above: ["permissionLabel"],
      left: index > 0 ? participantIds.slice(0, index) : undefined,
      right:
        index < participantIds.length - 1
          ? participantIds.slice(index + 1)
          : undefined,
      below: belowLifetime.length ? belowLifetime : undefined,
    };
  });
}

function _buildLifetimeRelations(
  participantIds: readonly string[],
  paints: ReadonlyMap<string, TextBounds | null>,
  showLifetime: boolean,
): StockTextNeighbors[] {
  if (!showLifetime) {
    return [];
  }
  const aboveFor = (lifetimeId: string): string[] => {
    const paint = paints.get(lifetimeId) ?? null;
    const overlappingParticipants = participantIds.filter((id) => {
      return _overlapsHorizontally(paint, paints.get(id) ?? null);
    });
    return ["permissionLabel", ...overlappingParticipants];
  };
  return [
    {
      slotId: "lifetime.value",
      above: aboveFor("lifetime.value"),
      right: ["lifetime.unit"],
    },
    {
      slotId: "lifetime.unit",
      above: aboveFor("lifetime.unit"),
      left: ["lifetime.value"],
    },
  ];
}

function _buildLeaseRelations(
  input: Readonly<Input>,
  slots: readonly TextSlot[],
): StockTextNeighbors[] {
  const participantIds = input.participants.map((_participant, index) => {
    return `participants.${index}.label`;
  });
  const paints = new Map(
    slots.map((slot) => {
      return [slot.slotId, getStockTextPaint(slot)];
    }),
  );
  const belowPermission = [
    ...participantIds,
    ...(input.showLifetime ? ["lifetime.value", "lifetime.unit"] : []),
  ];
  return [
    { slotId: "permissionLabel", below: belowPermission },
    ..._buildParticipantRelations(participantIds, paints, input.showLifetime),
    ..._buildLifetimeRelations(participantIds, paints, input.showLifetime),
    {
      slotId: "copy.dock",
      below: ["copy.unassigned", "copy.held", "copy.expired", "copy.example"],
    },
    {
      slotId: "copy.unassigned",
      above: ["copy.dock"],
      below: ["copy.expired", "copy.example"],
    },
    { slotId: "copy.held", above: ["copy.dock"], below: ["copy.example"] },
    {
      slotId: "copy.expired",
      above: ["copy.dock", "copy.unassigned"],
      below: ["copy.example"],
    },
    {
      slotId: "copy.example",
      above: ["copy.dock", "copy.unassigned", "copy.held", "copy.expired"],
    },
  ];
}

/**
 * Declares every painted text slot for `expiring-lease` using pure authored
 * socket, collar, pool dock, caption, and lifetime geometry, or returns `[]`
 * when `showLabels` is false.
 *
 * Called by `expiringLeaseContract` for Node preflight and by `ExpiringLease`
 * for checked SVG drawing.
 */
export function getExpiringLeaseTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): TextSlot[] {
  if (!input.showLabels) {
    return [];
  }
  const metrics = getLeaseThemeMetrics(theme);
  const obstacles = getLeaseSceneObstacles(input, metrics);
  const rawSlots: TextSlot[] = [
    ...getLeaseParticipantSlots(input, theme, obstacles),
    ...getLeaseCaptionSlots(input, theme, obstacles),
  ];
  return withStockTextClearance(
    rawSlots,
    _buildLeaseRelations(input, rawSlots),
  ).map((slot) => {
    if (!slot.availableBounds) {
      return slot;
    }
    return {
      ...slot,
      availableBounds: {
        ...slot.availableBounds,
        width: Math.max(0.01, slot.availableBounds.width),
        height: Math.max(0.01, slot.availableBounds.height),
      },
    };
  });
}
