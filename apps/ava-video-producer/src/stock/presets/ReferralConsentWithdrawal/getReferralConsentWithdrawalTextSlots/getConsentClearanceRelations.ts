import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ReferralConsentWithdrawal.schema";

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

function _getPermissionColumnIds(input: Readonly<Input>): string[] {
  return input.permissions.flatMap((_permission, index) => {
    return [
      `permissions.${index}.recipient`,
      ...(input.showPurpose ? [`permissions.${index}.purpose`] : []),
      `permissions.${index}.status`,
    ];
  });
}

function _getContactColumnIds(input: Readonly<Input>): string[] {
  return input.plannedContacts.flatMap((_contact, index) => {
    return [
      `plannedContacts.${index}.label`,
      `plannedContacts.${index}.status`,
    ];
  });
}

function _getHistoryColumnIds(
  input: Readonly<Input>,
  side: "left" | "right",
): string[] {
  if (input.priorRecords.length === 0) {
    return [];
  }
  const field = side === "left" ? "recipient" : "dateLabel";
  return [
    "labels.history",
    ...input.priorRecords.flatMap((_record, index) => {
      return [
        `priorRecords.${index}.${field}`,
        `priorRecords.${index}.summary`,
      ];
    }),
  ];
}

function _getAllConsentSlotIds(
  input: Readonly<Input>,
  permissionIds: readonly string[],
  contactIds: readonly string[],
): string[] {
  const historyIds = input.priorRecords.flatMap((_record, index) => {
    return [
      `priorRecords.${index}.recipient`,
      `priorRecords.${index}.dateLabel`,
      `priorRecords.${index}.summary`,
    ];
  });
  return [
    "labels.example",
    "people.participant",
    "people.worker",
    ...permissionIds,
    ...contactIds,
    ...(input.priorRecords.length > 0 ? ["labels.history"] : []),
    ...historyIds,
  ];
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

/** Returns symmetric transitive clearance relations for consent slots. */
export function getConsentClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const permissionIds = _getPermissionColumnIds(input);
  const contactIds = _getContactColumnIds(input);
  const allIds = _getAllConsentSlotIds(input, permissionIds, contactIds);
  const horizontalEdges: RelationEdge[] = [
    {
      first: "people.participant",
      second: "people.worker",
      axis: "horizontal",
    },
    ...input.priorRecords.map((_record, index): RelationEdge => {
      return {
        first: `priorRecords.${index}.recipient`,
        second: `priorRecords.${index}.dateLabel`,
        axis: "horizontal",
      };
    }),
  ];
  const edges: RelationEdge[] = [
    ..._createChainEdges(
      [
        "labels.example",
        "people.participant",
        ...permissionIds,
        ..._getHistoryColumnIds(input, "left"),
      ],
      "vertical",
    ),
    ..._createChainEdges(
      [
        "labels.example",
        "people.worker",
        ...contactIds,
        ..._getHistoryColumnIds(input, "right"),
      ],
      "vertical",
    ),
    ...horizontalEdges,
  ];
  return _createSymmetricNeighbors(allIds, edges);
}
