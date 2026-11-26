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

/**
 * Declares symmetric transitive text-to-text clearance relations across left
 * specification labels, right observation labels, observer names, and optional
 * difference captions.
 */
export function getPublicWorksClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const leftColumn = [
    "labels.example",
    "labels.specification",
    "specification.label",
    "specification.length",
    "specification.unit",
    "observers.0.label",
    ...(input.showDifference ? ["labels.difference"] : []),
  ];
  const rightColumn = [
    "labels.example",
    "labels.observation",
    "observation.label",
    "observation.length",
    "observation.sourceLabel",
    "observers.1.label",
    ...(input.showDifference ? ["difference.value"] : []),
  ];
  const allIds = [...new Set([...leftColumn, ...rightColumn])];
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
  _addChain(map, leftColumn, "above", "below");
  _addChain(map, rightColumn, "above", "below");
  const horizontalPairs: ReadonlyArray<readonly [string, string]> = [
    ["labels.specification", "labels.observation"],
    ["specification.label", "observation.label"],
    ["specification.length", "observation.length"],
    ["specification.unit", "observation.sourceLabel"],
    ["observers.0.label", "observers.1.label"],
    ...(input.showDifference
      ? ([["labels.difference", "difference.value"]] as const)
      : []),
  ];
  horizontalPairs.forEach(([leftId, rightId]) => {
    _addChain(map, [leftId, rightId], "left", "right");
  });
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
