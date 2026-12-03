import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../PopulationNormalizedMap.schema";

type RelationSets = {
  above: Set<string>;
  below: Set<string>;
  left: Set<string>;
  right: Set<string>;
};

const BOTTOM_LEFT_IDS = ["copy.records", "copy.population", "periodLabel"];
const BOTTOM_RIGHT_IDS = ["copy.per", "rateBase"];
const ALL_BOTTOM_IDS = [...BOTTOM_LEFT_IDS, ...BOTTOM_RIGHT_IDS];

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

function _wireLegendRelations(
  map: ReadonlyMap<string, RelationSets>,
  zoneIds: readonly string[],
): void {
  _addChain(
    map,
    ["copy.context", "copy.legend", "rateBase.normalized", ...BOTTOM_LEFT_IDS],
    "above",
    "below",
  );
  _addChain(
    map,
    ["copy.context", "copy.legend", "colorDomains.range", ...BOTTOM_LEFT_IDS],
    "above",
    "below",
  );
  _addChain(
    map,
    ["copy.context", "copy.legend", "colorDomains.range", ...BOTTOM_RIGHT_IDS],
    "above",
    "below",
  );
  _addBipartite(
    map,
    ["rateBase.normalized"],
    ["colorDomains.range", ...zoneIds],
    "right",
    "left",
  );
  _addBipartite(map, BOTTOM_LEFT_IDS, BOTTOM_RIGHT_IDS, "right", "left");
}

function _wireZoneRelations(
  map: ReadonlyMap<string, RelationSets>,
  zoneCount: number,
): void {
  const zoneGroups = Array.from({ length: zoneCount }, (_unused, index) => {
    return [
      `zones.${index}.label`,
      `zones.${index}.records`,
      `zones.${index}.population`,
      `zones.${index}.value`,
    ];
  });
  zoneGroups.forEach((group, index) => {
    const [labelId, recordsId, populationId, valueId] = group;
    _addBipartite(
      map,
      [labelId],
      [recordsId, populationId, valueId],
      "below",
      "above",
    );
    _addChain(map, [recordsId, populationId], "above", "below");
    _addBipartite(map, [recordsId, populationId], [valueId], "right", "left");
    _addBipartite(
      map,
      ["copy.context", "copy.legend", "colorDomains.range"],
      group,
      "below",
      "above",
    );
    _addBipartite(map, group, ALL_BOTTOM_IDS, "below", "above");
    zoneGroups.slice(index + 1).forEach((lowerGroup) => {
      _addBipartite(map, group, lowerGroup, "below", "above");
    });
  });
}

/**
 * Declares symmetric transitive text-to-text clearance relations across legend
 * captions, rate headers, and every zone fraction shelf.
 */
export function getPopulationClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const zoneIds = input.zones.flatMap((_zone, index) => {
    return [
      `zones.${index}.label`,
      `zones.${index}.records`,
      `zones.${index}.population`,
      `zones.${index}.value`,
    ];
  });
  const allIds = [
    "copy.context",
    "copy.legend",
    "colorDomains.range",
    ...BOTTOM_LEFT_IDS,
    ...BOTTOM_RIGHT_IDS,
    "rateBase.normalized",
    ...zoneIds,
  ];
  const map = _createRelationMap(allIds);
  _wireLegendRelations(map, zoneIds);
  _wireZoneRelations(map, input.zones.length);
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
