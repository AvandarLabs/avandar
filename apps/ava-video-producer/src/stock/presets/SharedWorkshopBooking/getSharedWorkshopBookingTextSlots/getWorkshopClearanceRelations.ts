import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../SharedWorkshopBooking.schema";

type RelationEdge = Readonly<{
  first: string;
  second: string;
  axis: "vertical" | "horizontal";
}>;

function _createChainEdges(
  orderedIds: readonly string[],
  axis: "vertical" | "horizontal",
): RelationEdge[] {
  return orderedIds.flatMap((first, firstIndex) => {
    return orderedIds.slice(firstIndex + 1).map((second) => {
      return { first, second, axis };
    });
  });
}

function _createSymmetricNeighbors(
  slotIds: readonly string[],
  edges: readonly RelationEdge[],
): StockTextNeighbors[] {
  return slotIds.map((slotId) => {
    const above = new Set<string>();
    const below = new Set<string>();
    const left = new Set<string>();
    const right = new Set<string>();
    edges.forEach((edge) => {
      if (edge.axis === "vertical") {
        if (edge.first === slotId) {
          below.add(edge.second);
        }
        if (edge.second === slotId) {
          above.add(edge.first);
        }
        return;
      }
      if (edge.first === slotId) {
        right.add(edge.second);
      }
      if (edge.second === slotId) {
        left.add(edge.first);
      }
    });
    return {
      slotId,
      above: [...above],
      below: [...below],
      left: [...left],
      right: [...right],
    };
  });
}

function _getWorkshopStaticSlotIds(
  input: Readonly<Input>,
  hasUnresolved: boolean,
  timeSlotIds: readonly string[],
): string[] {
  const legendIds = input.requests.flatMap((_request, index) => {
    return [`requests.${index}.legendNumber`, `requests.${index}.participant`];
  });
  return [
    "labels.example",
    "labels.requested",
    "labels.agreed",
    ...(hasUnresolved ? ["labels.unresolved"] : []),
    ...timeSlotIds,
    "machine.label",
    ...legendIds,
  ];
}

/**
 * Declares symmetric transitive directional clearance relations between
 * captions, participant legend rows, time-slot labels, and machine label.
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
  const legendNumbers = input.requests.map((_request, index) => {
    return `requests.${index}.legendNumber`;
  });
  const participantIds = input.requests.map((_request, index) => {
    return `requests.${index}.participant`;
  });
  const rightPrefix = [
    "labels.example",
    "labels.requested",
    ...(hasUnresolved ? ["labels.unresolved"] : []),
  ];
  const edges: RelationEdge[] = [
    ..._createChainEdges(
      ["labels.example", ...legendNumbers, "labels.agreed", "machine.label"],
      "vertical",
    ),
    ..._createChainEdges(
      ["labels.example", ...participantIds, "labels.agreed", "machine.label"],
      "vertical",
    ),
    ...timeSlotIds.flatMap((timeSlotId) => {
      return _createChainEdges([...rightPrefix, timeSlotId], "vertical");
    }),
    ...input.requests.flatMap((_request, index) => {
      return _createChainEdges(
        [`requests.${index}.legendNumber`, `requests.${index}.participant`],
        "horizontal",
      );
    }),
    ..._createChainEdges(["machine.label", ...timeSlotIds], "horizontal"),
  ];
  return _createSymmetricNeighbors(
    _getWorkshopStaticSlotIds(input, hasUnresolved, timeSlotIds),
    edges,
  );
}
