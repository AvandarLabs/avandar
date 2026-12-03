import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../PublicationSnapshotSlice.schema";

type RelationSets = {
  above: Set<string>;
  below: Set<string>;
  left: Set<string>;
  right: Set<string>;
};

type RelationMap = Map<string, RelationSets>;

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

function _addVerticalPair(
  map: RelationMap,
  upper: string,
  lower: string,
): void {
  _ensureEntry(map, upper).below.add(lower);
  _ensureEntry(map, lower).above.add(upper);
}

function _addHorizontalPair(
  map: RelationMap,
  leftId: string,
  rightId: string,
): void {
  _ensureEntry(map, leftId).right.add(rightId);
  _ensureEntry(map, rightId).left.add(leftId);
}

function _addHorizontalChain(
  map: RelationMap,
  orderedIds: readonly string[],
): void {
  orderedIds.forEach((leftId, leftIndex) => {
    orderedIds.slice(leftIndex + 1).forEach((rightId) => {
      _addHorizontalPair(map, leftId, rightId);
    });
  });
}

/**
 * Builds symmetric transitive vertical and horizontal text-to-text clearance
 * relations for every coexisting heading and metadata pair.
 */
export function getSnapshotClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const map: RelationMap = new Map();
  _addVerticalPair(map, "copy.context", "copy.source");
  _addVerticalPair(map, "copy.context", "copy.result");
  _addHorizontalPair(map, "copy.source", "copy.result");
  _addVerticalPair(map, "copy.result", "publication.label");
  _addVerticalPair(map, "publication.revision", "publication.audience");

  const selectedColumnIds = new Set(input.selection.columnIds);
  const sourceColumnIds = input.table.columns.flatMap((column, index) => {
    const selected = selectedColumnIds.has(column.id);
    return input.showExcludedCells || selected
      ? [`source.columns.${index}.label`]
      : [];
  });
  _addHorizontalChain(map, sourceColumnIds);
  sourceColumnIds.forEach((id) => {
    _addVerticalPair(map, "copy.source", id);
  });

  const snapshotColumnIds = input.selection.columnIds.map(
    (_colId, selectedIndex) => {
      return `snapshot.columns.${selectedIndex}.label`;
    },
  );
  _addHorizontalChain(map, snapshotColumnIds);
  snapshotColumnIds.forEach((id) => {
    _addVerticalPair(map, "copy.result", id);
    _addVerticalPair(map, "publication.label", id);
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
