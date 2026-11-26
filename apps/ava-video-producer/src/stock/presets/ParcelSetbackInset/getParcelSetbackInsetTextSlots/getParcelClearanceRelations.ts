import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ParcelSetbackInset.schema";

type RelationSets = {
  above: Set<string>;
  below: Set<string>;
  left: Set<string>;
  right: Set<string>;
};

function _getParcelLedgerIds(input: Readonly<Input>): string[] {
  return input.parcels.flatMap((parcel, index) => {
    const width = Math.max(0, parcel.width - 2 * input.setback);
    const height = Math.max(0, parcel.height - 2 * input.setback);
    return [
      `parcels.${index}.label`,
      ...(input.showDimensions
        ? [
            `parcels.${index}.originalDimensions`,
            `parcels.${index}.insetDimensions`,
          ]
        : []),
      ...(width === 0 || height === 0 ? [`parcels.${index}.empty`] : []),
    ];
  });
}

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

function _addBipartite(
  map: ReadonlyMap<string, RelationSets>,
  firstIds: readonly string[],
  secondIds: readonly string[],
  firstKey: "below" | "right",
  secondKey: "above" | "left",
): void {
  firstIds.forEach((firstId) => {
    const firstEntry = map.get(firstId);
    if (!firstEntry) {
      return;
    }
    secondIds.forEach((secondId) => {
      const secondEntry = map.get(secondId);
      if (!secondEntry) {
        return;
      }
      firstEntry[firstKey].add(secondId);
      secondEntry[secondKey].add(firstId);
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

function _wireRelations(
  map: ReadonlyMap<string, RelationSets>,
  structureIds: readonly string[],
  ledgerIds: readonly string[],
): void {
  _addChain(
    map,
    ["copy.parcel", "copy.envelope", "copy.clearance"],
    "left",
    "right",
  );
  _addChain(
    map,
    ["copy.context", "copy.parcel", ...structureIds, "copy.unit"],
    "above",
    "below",
  );
  _addChain(
    map,
    ["copy.context", "copy.envelope", ...structureIds, "copy.unit"],
    "above",
    "below",
  );
  _addChain(
    map,
    ["copy.context", "copy.clearance", "setback", ...ledgerIds, "copy.unit"],
    "above",
    "below",
  );
  _addBipartite(map, ["copy.envelope"], ledgerIds, "below", "above");
  _addBipartite(
    map,
    ["copy.parcel", "copy.envelope"],
    ["setback"],
    "right",
    "left",
  );
  _addBipartite(map, structureIds, ledgerIds, "right", "left");
}

/**
 * Declares symmetric transitive text-to-text clearance relations across header
 * captions, structure labels, and the right-hand parcel ledger column.
 */
export function getParcelClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const ledgerIds = _getParcelLedgerIds(input);
  const structureIds = [
    "structure.label",
    ...(input.showDimensions ? ["structure.dimensions"] : []),
  ];
  const allIds = [
    "copy.context",
    "copy.parcel",
    "copy.envelope",
    "copy.clearance",
    "setback",
    ...structureIds,
    ...ledgerIds,
    "copy.unit",
  ];
  const map = _createRelationMap(allIds);
  _wireRelations(map, structureIds, ledgerIds);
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
