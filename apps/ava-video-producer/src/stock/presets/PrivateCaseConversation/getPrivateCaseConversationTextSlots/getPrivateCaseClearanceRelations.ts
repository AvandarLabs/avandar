import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../PrivateCaseConversation.schema";

type RelationSets = {
  above: Set<string>;
  below: Set<string>;
  left: Set<string>;
  right: Set<string>;
};

const ALL_SLOT_IDS = [
  "copy.example",
  "requestLabel",
  "roomLabels.meeting",
  "copy.hold",
  "roomLabels.waiting",
  "copy.acknowledgement",
  "people.0.label",
  "people.1.label",
  "people.2.label",
] as const;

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

function _addBipartiteHorizontal(
  map: ReadonlyMap<string, RelationSets>,
  leftIds: readonly string[],
  rightIds: readonly string[],
): void {
  leftIds.forEach((leftId) => {
    const leftEntry = map.get(leftId);
    if (!leftEntry) {
      return;
    }
    rightIds.forEach((rightId) => {
      const rightEntry = map.get(rightId);
      if (!rightEntry) {
        return;
      }
      leftEntry.right.add(rightId);
      rightEntry.left.add(leftId);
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

function _createRelationMap(): Map<string, RelationSets> {
  return new Map<string, RelationSets>(
    ALL_SLOT_IDS.map((slotId) => {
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
}

function _wireRelations(
  map: ReadonlyMap<string, RelationSets>,
  participantId: string,
  workerId: string,
  supporterId: string,
): void {
  const meetingColumn = ["copy.example", "requestLabel", "roomLabels.meeting"];
  _addChain(
    map,
    [...meetingColumn, participantId, supporterId, "copy.hold"],
    "above",
    "below",
  );
  _addChain(
    map,
    [...meetingColumn, workerId, supporterId, "copy.hold"],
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
  _addChain(map, [participantId, workerId], "left", "right");
  _addBipartiteHorizontal(
    map,
    ["requestLabel", "roomLabels.meeting", participantId, workerId],
    ["copy.acknowledgement", "roomLabels.waiting"],
  );
}

/**
 * Declares symmetric transitive text-to-text clearance relations across header,
 * meeting room, waiting room, and participant role labels.
 */
export function getPrivateCaseClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const map = _createRelationMap();
  _wireRelations(
    map,
    _getRoleSlotId(input, "participant"),
    _getRoleSlotId(input, "worker"),
    _getRoleSlotId(input, "supporter"),
  );
  return ALL_SLOT_IDS.map((slotId) => {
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
