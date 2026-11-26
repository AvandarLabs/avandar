import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../SharedWorkshopBooking.schema";

function _getLegendRelations(count: number): StockTextNeighbors[] {
  const last = count - 1;
  return Array.from({ length: count }, (_unused, index) => {
    const aboveLegend =
      index === 0 ? ["labels.example"] : [`requests.${index - 1}.legendNumber`];
    const belowLegend =
      index === last
        ? ["labels.agreed"]
        : [`requests.${index + 1}.legendNumber`];
    const abovePart =
      index === 0 ? ["labels.example"] : [`requests.${index - 1}.participant`];
    const belowPart =
      index === last
        ? ["labels.agreed"]
        : [`requests.${index + 1}.participant`];
    return [
      {
        slotId: `requests.${index}.legendNumber`,
        above: aboveLegend,
        below: belowLegend,
        right: [`requests.${index}.participant`],
      },
      {
        slotId: `requests.${index}.participant`,
        above: abovePart,
        below: belowPart,
        left: [`requests.${index}.legendNumber`],
      },
    ];
  }).flat();
}

function _getTimeSlotRelations(
  timeSlotIds: readonly string[],
  hasUnresolved: boolean,
): StockTextNeighbors[] {
  return timeSlotIds.map((slotId, index): StockTextNeighbors => {
    return {
      slotId,
      left: index === 0 ? ["machine.label"] : [timeSlotIds[index - 1]],
      ...(index < timeSlotIds.length - 1
        ? { right: [timeSlotIds[index + 1]] }
        : {}),
      ...(hasUnresolved ? { above: ["labels.unresolved"] } : {}),
    };
  });
}

function _getCaptionRelations(
  last: number,
  timeSlotIds: readonly string[],
  hasUnresolved: boolean,
): StockTextNeighbors[] {
  return [
    {
      slotId: "labels.example",
      below: [
        "labels.requested",
        "requests.0.legendNumber",
        "requests.0.participant",
      ],
    },
    {
      slotId: "labels.requested",
      above: ["labels.example"],
      ...(hasUnresolved ? { below: ["labels.unresolved"] } : {}),
    },
    {
      slotId: "labels.agreed",
      above: [`requests.${last}.legendNumber`, `requests.${last}.participant`],
      below: ["machine.label"],
    },
    ...(hasUnresolved
      ? [
          {
            slotId: "labels.unresolved",
            above: ["labels.requested"],
            below: timeSlotIds,
          },
        ]
      : []),
    {
      slotId: "machine.label",
      above: ["labels.agreed"],
      right: [timeSlotIds[0]],
    },
  ];
}

/**
 * Declares symmetric directional clearance relations between captions,
 * participant legend rows, time-slot labels, and machine label.
 */
export function getWorkshopClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const hasUnresolved = input.requests.some((request) => {
    return request.agreedSlotId === null;
  });
  const timeSlotIds = input.timeSlots.map((_slot, index) => {
    return `timeSlots.${index}.label`;
  });
  return [
    ..._getCaptionRelations(
      input.requests.length - 1,
      timeSlotIds,
      hasUnresolved,
    ),
    ..._getLegendRelations(input.requests.length),
    ..._getTimeSlotRelations(timeSlotIds, hasUnresolved),
  ];
}
