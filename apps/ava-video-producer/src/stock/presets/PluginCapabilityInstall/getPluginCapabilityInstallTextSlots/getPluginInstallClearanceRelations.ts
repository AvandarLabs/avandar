import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../PluginCapabilityInstall.schema";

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

function _addVerticalChain(
  map: RelationMap,
  orderedIds: readonly string[],
): void {
  orderedIds.forEach((upper, upperIndex) => {
    orderedIds.slice(upperIndex + 1).forEach((lower) => {
      _addVerticalPair(map, upper, lower);
    });
  });
}

function _addCategoryClearances(
  map: RelationMap,
  input: Readonly<Input>,
  footerChain: readonly string[],
): void {
  const isInstall = input.installation.choice === "install";
  const settledStatusId = isInstall ? "copy.installed" : "copy.deferred";
  const categoryLabelIds = input.categories.map((_category, index) => {
    return `categories.${index}.label`;
  });
  ["copy.emptySocket", settledStatusId].forEach((statusId) => {
    _addVerticalChain(map, [
      statusId,
      "installation.decisionLabel",
      ...categoryLabelIds,
      ...footerChain,
    ]);
  });
  if (!isInstall) {
    return;
  }
  const categoryCountIds = input.categories.map((_category, index) => {
    return `categories.${index}.count`;
  });
  _addVerticalChain(map, categoryCountIds);
  input.categories.forEach((_category, index) => {
    _addHorizontalPair(
      map,
      `categories.${index}.label`,
      `categories.${index}.count`,
    );
  });
}

/**
 * Builds symmetric transitive vertical and horizontal text-to-text clearance
 * relations for every coexisting slot pair in `plugin-capability-install`.
 */
export function getPluginInstallClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const map: RelationMap = new Map();
  const isInstall = input.installation.choice === "install";
  const footerChain = isInstall
    ? ["copy.result", "copy.example"]
    : ["copy.example"];
  _addVerticalChain(map, [
    "copy.workspace",
    "copy.records",
    "utility.fieldLabel",
    ...footerChain,
  ]);
  _addVerticalPair(map, "utility.label", "utility.operationLabel");
  if (input.showRecordIds) {
    input.records.forEach((_record, index) => {
      _addHorizontalPair(
        map,
        `records.${index}.id`,
        `records.${index}.categoryLabel`,
      );
    });
  }
  _addCategoryClearances(map, input, footerChain);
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
