import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { LeakFramePose } from "../RecurringLeakPreventionTextGeometry";

/** Visibility predicate paired with a declared leak-prevention text slot. */
export type LeakSlotEntry = {
  slot: WrappedTextSlot;
  isVisible: (pose: Readonly<LeakFramePose>) => boolean;
};

type LeakClearanceOptions = {
  entries: readonly LeakSlotEntry[];
  timeline: readonly LeakFramePose[];
  observationSlotId: string;
  phaseSlotIds: readonly string[];
};

type RelationSets = {
  above: Set<string>;
  below: Set<string>;
  left: Set<string>;
  right: Set<string>;
};

type RelationMap = Map<string, RelationSets>;

type LeakClearancePair = {
  firstId: string;
  secondId: string;
  relation: "above" | "left-of";
};

function _ensureEntry(map: RelationMap, slotId: string): RelationSets {
  const existing = map.get(slotId);
  if (existing) {
    return existing;
  }
  const created: RelationSets = {
    above: new Set<string>(),
    below: new Set<string>(),
    left: new Set<string>(),
    right: new Set<string>(),
  };
  map.set(slotId, created);
  return created;
}

function _slotsCoexist(
  timeline: readonly LeakFramePose[],
  firstEntry: Readonly<LeakSlotEntry>,
  secondEntry: Readonly<LeakSlotEntry>,
): boolean {
  return timeline.some((pose) => {
    return firstEntry.isVisible(pose) && secondEntry.isVisible(pose);
  });
}

function _getCandidatePairs(
  observationSlotId: string,
  phaseSlotIds: readonly string[],
): LeakClearancePair[] {
  const bottomRowIds = ["workerLabel", ...phaseSlotIds, observationSlotId];
  return [
    { firstId: "repair.label", secondId: "fixtureLabel", relation: "left-of" },
    { firstId: "repair.label", secondId: "workerLabel", relation: "above" },
    {
      firstId: "workerLabel",
      secondId: observationSlotId,
      relation: "left-of",
    },
    ...phaseSlotIds.flatMap((phaseSlotId) => {
      return [
        {
          firstId: "workerLabel",
          secondId: phaseSlotId,
          relation: "left-of" as const,
        },
        {
          firstId: phaseSlotId,
          secondId: observationSlotId,
          relation: "left-of" as const,
        },
      ];
    }),
    ...bottomRowIds.map((bottomId) => {
      return {
        firstId: bottomId,
        secondId: "labels.example",
        relation: "above" as const,
      };
    }),
  ];
}

function _addPairIfCoexisting(
  map: RelationMap,
  entryMap: ReadonlyMap<string, LeakSlotEntry>,
  timeline: readonly LeakFramePose[],
  pair: Readonly<LeakClearancePair>,
): void {
  const firstEntry = entryMap.get(pair.firstId);
  const secondEntry = entryMap.get(pair.secondId);
  if (!firstEntry || !secondEntry) {
    return;
  }
  if (!_slotsCoexist(timeline, firstEntry, secondEntry)) {
    return;
  }
  if (pair.relation === "above") {
    _ensureEntry(map, pair.firstId).below.add(pair.secondId);
    _ensureEntry(map, pair.secondId).above.add(pair.firstId);
    return;
  }
  _ensureEntry(map, pair.firstId).right.add(pair.secondId);
  _ensureEntry(map, pair.secondId).left.add(pair.firstId);
}

/** Builds symmetric transitive horizontal and vertical neighbor sets. */
export function getLeakClearanceRelations(
  options: Readonly<LeakClearanceOptions>,
): StockTextNeighbors[] {
  const { entries, timeline, observationSlotId, phaseSlotIds } = options;
  const entryMap = new Map<string, LeakSlotEntry>(
    entries.map((entry) => {
      return [entry.slot.slotId, entry];
    }),
  );
  const map: RelationMap = new Map();
  _getCandidatePairs(observationSlotId, phaseSlotIds).forEach((pair) => {
    _addPairIfCoexisting(map, entryMap, timeline, pair);
  });
  return [...map.entries()].map(([slotId, sets]) => {
    return {
      slotId,
      above: [...sets.above],
      below: [...sets.below],
      left: [...sets.left],
      right: [...sets.right],
    };
  });
}
