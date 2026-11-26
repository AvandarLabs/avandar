import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../PublicWorksMeasurementCheck.schema";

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

function _createRelationMap(
  allIds: readonly string[],
): Map<string, RelationSets> {
  return new Map<string, RelationSets>(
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
}

/**
 * Declares symmetric transitive text-to-text clearance relations across left
 * specification labels, right observation labels, observer names, and optional
 * difference captions.
 */
export function getPublicWorksClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const leftBody = [
    "labels.specification",
    "specification.label",
    "specification.length",
    "specification.unit",
    "observers.0.label",
    ...(input.showDifference ? ["labels.difference"] : []),
  ];
  const rightBody = [
    "labels.observation",
    "observation.label",
    "observation.length",
    "observation.sourceLabel",
    "observers.1.label",
    ...(input.showDifference ? ["difference.value"] : []),
  ];
  const allIds = ["labels.example", ...leftBody, ...rightBody];
  const map = _createRelationMap(allIds);
  _addChain(map, ["labels.example", ...leftBody], "above", "below");
  _addChain(map, ["labels.example", ...rightBody], "above", "below");
  _addBipartiteHorizontal(map, leftBody, rightBody);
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
