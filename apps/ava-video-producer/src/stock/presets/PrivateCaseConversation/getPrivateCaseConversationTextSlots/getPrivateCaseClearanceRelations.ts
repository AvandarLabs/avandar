import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../PrivateCaseConversation.schema";

type RelationSets = {
  above: Set<string>;
  below: Set<string>;
  left: Set<string>;
  right: Set<string>;
};

function _addChain(
  map: ReadonlyMap<string, RelationSets>,
  ids: readonly string[],
  beforeKey: "above" | "left",
  afterKey: "below" | "right",
): void {
  ids.forEach((slotId, index) => {
    const entry = map.get(slotId);
    if (!entry) {
      return;
    }
    ids.slice(0, index).forEach((beforeId) => {
      entry[beforeKey].add(beforeId);
    });
    ids.slice(index + 1).forEach((afterId) => {
      entry[afterKey].add(afterId);
    });
  });
}

function _getRoleSlotId(
  input: Readonly<Input>,
  role: Input["people"][number]["role"],
): string {
  const index = input.people.findIndex((person) => {
    return person.role === role;
  });
  return `people.${index}.label`;
}

/**
 * Declares symmetric transitive text-to-text clearance relations across header,
 * meeting room, waiting room, and participant role labels.
 */
export function getPrivateCaseClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const participantId = _getRoleSlotId(input, "participant");
  const workerId = _getRoleSlotId(input, "worker");
  const supporterId = _getRoleSlotId(input, "supporter");
  const allIds = [
    "copy.example",
    "requestLabel",
    "roomLabels.meeting",
    "copy.hold",
    "roomLabels.waiting",
    "copy.acknowledgement",
    "people.0.label",
    "people.1.label",
    "people.2.label",
  ];
  const map = new Map<string, RelationSets>(
    allIds.map((slotId) => {
      return [
        slotId,
        {
          above: new Set<string>(),
          below: new Set<string>(),
          left: new Set<string>(),
          right: new Set<string>(),
        },
      ];
    }),
  );
  _addChain(
    map,
    [
      "copy.example",
      "requestLabel",
      "roomLabels.meeting",
      participantId,
      supporterId,
      "copy.hold",
    ],
    "above",
    "below",
  );
  _addChain(
    map,
    [
      "copy.example",
      "requestLabel",
      "roomLabels.meeting",
      workerId,
      supporterId,
      "copy.hold",
    ],
    "above",
    "below",
  );
  _addChain(
    map,
    [
      "copy.example",
      "copy.acknowledgement",
      "roomLabels.waiting",
      supporterId,
      "copy.hold",
    ],
    "above",
    "below",
  );
  _addChain(map, ["requestLabel", "copy.acknowledgement"], "left", "right");
  _addChain(map, ["roomLabels.meeting", "roomLabels.waiting"], "left", "right");
  _addChain(map, [participantId, workerId], "left", "right");
  return allIds.map((slotId) => {
    const entry = map.get(slotId);
    return {
      slotId,
      above: [...(entry?.above ?? [])],
      below: [...(entry?.below ?? [])],
      left: [...(entry?.left ?? [])],
      right: [...(entry?.right ?? [])],
    };
  });
}
