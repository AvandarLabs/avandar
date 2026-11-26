import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../FictionalConflictGlobe.schema";

type GlobeSlotLayout = Readonly<{
  slotId: string;
  xMin: number;
  xMax: number;
  y: number;
}>;

function _doHorizontalSpansOverlap(
  first: GlobeSlotLayout,
  second: GlobeSlotLayout,
): boolean {
  return first.xMin < second.xMax && second.xMin < first.xMax;
}

function _getSlotLayouts(input: Readonly<Input>): GlobeSlotLayout[] {
  const baseLayouts: GlobeSlotLayout[] = [
    { slotId: "scenarioCaption", xMin: 50, xMax: 900, y: 45 },
    { slotId: "markerMeaning", xMin: 50, xMax: 770, y: 550 },
    { slotId: "incidents.count", xMin: 790, xMax: 890, y: 550 },
  ];
  if (!input.showLabels) {
    return baseLayouts;
  }
  const incidentLayouts = input.incidents.flatMap((_incident, index) => {
    const labelY = 145 + index * 100;
    return [
      {
        slotId: `incidents.${index}.index`,
        xMin: 616,
        xMax: 641,
        y: labelY,
      },
      {
        slotId: `incidents.${index}.label`,
        xMin: 650,
        xMax: 910,
        y: labelY,
      },
    ];
  });
  return [...baseLayouts, ...incidentLayouts];
}

function _createNeighborsForSlot(
  slot: GlobeSlotLayout,
  allSlots: readonly GlobeSlotLayout[],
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
 * Declares symmetric transitive directional clearance relations across the top
 * caption, bottom legend, count, and optional incident callout rows.
 */
export function getGlobeClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const allSlots = _getSlotLayouts(input);
  return allSlots.map((slot) => {
    return _createNeighborsForSlot(slot, allSlots);
  });
}
