import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../DoseCohortReturnPaths.schema";

type DoseSlotLayout = Readonly<{
  slotId: string;
  xMin: number;
  xMax: number;
  y: number;
}>;

const LEGEND_IDS = [
  "copy.recorded",
  "copy.missed",
  "copy.notDue",
  "copy.unknown",
] as const;

function _doHorizontalSpansOverlap(
  first: DoseSlotLayout,
  second: DoseSlotLayout,
): boolean {
  return first.xMin < second.xMax && second.xMin < first.xMax;
}

function _getHeaderLayouts(input: Readonly<Input>): DoseSlotLayout[] {
  const visitLayouts = input.visits.flatMap((_visit, index) => {
    const settledX = 380 + index * 155;
    const labelLayout: DoseSlotLayout = {
      slotId: `visits.${index}.label`,
      xMin: settledX - 75,
      xMax: settledX + 65 + 35,
      y: 100,
    };
    const fractionLayout: DoseSlotLayout[] = input.showFractions
      ? [
          {
            slotId: `visits.${index}.fraction`,
            xMin: settledX - 77.5,
            xMax: settledX + 77.5 + 35,
            y: 150,
          },
        ]
      : [];
    return [labelLayout, ...fractionLayout];
  });
  return [
    { slotId: "sceneLabel", xMin: 32, xMax: 732, y: 30 },
    { slotId: "copy.baseline", xMin: 32, xMax: 392, y: 60 },
    { slotId: "baselineCount", xMin: 415, xMax: 960, y: 60 },
    ...visitLayouts,
  ];
}

function _getLaneAndLegendLayouts(input: Readonly<Input>): DoseSlotLayout[] {
  const participantLayouts = input.participants.map((_person, index) => {
    return {
      slotId: `participants.${index}.label`,
      xMin: 32,
      xMax: 247,
      y: 180 + index * 40,
    };
  });
  const legendLayouts = LEGEND_IDS.map((slotId, index) => {
    return {
      slotId,
      xMin: 22 + index * 230,
      xMax: 237 + index * 230,
      y: 510,
    };
  });
  const retainedLayout: DoseSlotLayout[] = input.showFractions
    ? [{ slotId: "copy.retained", xMin: 32, xMax: 912, y: 585 }]
    : [];
  return [...participantLayouts, ...legendLayouts, ...retainedLayout];
}

function _createNeighborsForSlot(
  slot: DoseSlotLayout,
  allSlots: readonly DoseSlotLayout[],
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
 * Declares symmetric transitive directional clearance relations across all
 * headers, visit columns, participant lanes, legend captions, and fractions.
 */
export function getDoseClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const allSlots = [
    ..._getHeaderLayouts(input),
    ..._getLaneAndLegendLayouts(input),
  ];
  return allSlots.map((slot) => {
    return _createNeighborsForSlot(slot, allSlots);
  });
}
