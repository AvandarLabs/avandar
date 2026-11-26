import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../BatteryDispatchBalance.schema";

type RelationBucket = {
  above: Set<string>;
  below: Set<string>;
  left: Set<string>;
  right: Set<string>;
};

const TERM_KEYS = [
  "initialStored",
  "chargeInput",
  "finalStored",
  "delivered",
  "chargeLoss",
  "dischargeLoss",
] as const;

function _addRow(ids: readonly string[]): StockTextNeighbors[] {
  return ids.map((slotId, index) => {
    return {
      slotId,
      left: ids.slice(0, index),
      right: ids.slice(index + 1),
    };
  });
}

function _addVerticalChain(
  levels: ReadonlyArray<readonly string[]>,
): StockTextNeighbors[] {
  return levels.flatMap((level, index) => {
    const above = levels.slice(0, index).flat();
    const below = levels.slice(index + 1).flat();
    return level.map((slotId) => {
      return { slotId, above, below };
    });
  });
}

function _appendBucket(
  bucket: RelationBucket,
  entry: Readonly<StockTextNeighbors>,
): void {
  (entry.above ?? []).forEach((id) => {
    bucket.above.add(id);
  });
  (entry.below ?? []).forEach((id) => {
    bucket.below.add(id);
  });
  (entry.left ?? []).forEach((id) => {
    bucket.left.add(id);
  });
  (entry.right ?? []).forEach((id) => {
    bucket.right.add(id);
  });
}

function _mergeRelations(
  entries: readonly StockTextNeighbors[],
): StockTextNeighbors[] {
  const buckets = new Map<string, RelationBucket>();
  entries.forEach((entry) => {
    const existing = buckets.get(entry.slotId) ?? {
      above: new Set<string>(),
      below: new Set<string>(),
      left: new Set<string>(),
      right: new Set<string>(),
    };
    buckets.set(entry.slotId, existing);
    _appendBucket(existing, entry);
  });
  return [...buckets.entries()].map(([slotId, sets]) => {
    return {
      slotId,
      above: [...sets.above],
      below: [...sets.below],
      left: [...sets.left],
      right: [...sets.right],
    };
  });
}

function _getVerticalOperatorRelations(): StockTextNeighbors[] {
  return [
    ..._addVerticalChain([
      ["windows.chargeLabel"],
      ["decision.actorLabel"],
      ["windows.sourceLabel"],
      ["copy.unit"],
      ["equation.initialStored.operator"],
      ["copy.disclaimer"],
    ]),
    ..._addVerticalChain([
      ["windows.chargeLabel"],
      ["decision.actorLabel"],
      ["equation.chargeInput.operator", "equation.finalStored.operator"],
      ["copy.disclaimer"],
    ]),
    ..._addVerticalChain([
      ["windows.dispatchLabel"],
      ["decision.actionLabel"],
      ["copy.capacity"],
      ["battery.capacityKwh"],
      ["windows.loadLabel"],
      ["equation.delivered.operator", "equation.chargeLoss.operator"],
      ["copy.disclaimer"],
    ]),
  ];
}

function _getVerticalWindowRelations(): StockTextNeighbors[] {
  return [
    ..._addRow(["windows.sourceLabel", "copy.capacity"]),
    ..._addRow(["windows.sourceLabel", "battery.capacityKwh"]),
    ..._addVerticalChain([
      ["windows.chargeLabel"],
      ["decision.actorLabel"],
      ["windows.sourceLabel"],
      ["copy.unit"],
      ["equation.initialStored.label", "equation.chargeInput.label"],
      ["equation.initialStored.value", "equation.chargeInput.value"],
      ["copy.disclaimer"],
    ]),
    ..._addVerticalChain([
      ["windows.chargeLabel"],
      ["decision.actorLabel"],
      ["equation.finalStored.label"],
      ["equation.finalStored.value"],
      ["copy.disclaimer"],
    ]),
    ..._addVerticalChain([
      ["windows.dispatchLabel"],
      ["decision.actionLabel"],
      ["copy.capacity"],
      ["battery.capacityKwh"],
      ["windows.loadLabel"],
      [
        "equation.delivered.label",
        "equation.chargeLoss.label",
        "equation.dischargeLoss.label",
      ],
      [
        "equation.delivered.value",
        "equation.chargeLoss.value",
        "equation.dischargeLoss.value",
      ],
      ["copy.disclaimer"],
    ]),
    ..._getVerticalOperatorRelations(),
  ];
}

function _getHorizontalOperatorRelations(): StockTextNeighbors[] {
  const centerOps = [
    "equation.chargeInput.operator",
    "equation.finalStored.operator",
    "equation.delivered.operator",
  ];
  return [
    ..._addVerticalChain([
      ["windows.chargeLabel"],
      ["decision.actorLabel"],
      ["windows.sourceLabel"],
      ["copy.unit"],
      ["equation.initialStored.operator"],
      ["copy.disclaimer"],
    ]),
    ..._addVerticalChain([
      ["windows.chargeLabel"],
      ["decision.actorLabel"],
      ["copy.capacity"],
      ["battery.capacityKwh"],
      centerOps,
      ["copy.disclaimer"],
    ]),
    ..._addVerticalChain([
      ["windows.dispatchLabel"],
      ["decision.actionLabel"],
      ["copy.capacity"],
      ["battery.capacityKwh"],
      centerOps,
      ["copy.disclaimer"],
    ]),
    ..._addVerticalChain([
      ["windows.dispatchLabel"],
      ["decision.actionLabel"],
      ["windows.loadLabel"],
      ["equation.chargeLoss.operator"],
      ["copy.disclaimer"],
    ]),
  ];
}

function _getHorizontalWindowRelations(): StockTextNeighbors[] {
  const centerTail = [
    ["copy.capacity"],
    ["battery.capacityKwh"],
    ["equation.finalStored.label", "equation.delivered.label"],
    ["equation.finalStored.value", "equation.delivered.value"],
    ["copy.disclaimer"],
  ];
  return [
    ..._addRow(["windows.sourceLabel", "copy.capacity", "windows.loadLabel"]),
    ..._addRow([
      "windows.sourceLabel",
      "battery.capacityKwh",
      "windows.loadLabel",
    ]),
    ..._addVerticalChain([
      ["windows.chargeLabel"],
      ["decision.actorLabel"],
      ["windows.sourceLabel"],
      ["copy.unit"],
      ["equation.initialStored.label", "equation.chargeInput.label"],
      ["equation.initialStored.value", "equation.chargeInput.value"],
      ["copy.disclaimer"],
    ]),
    ..._addVerticalChain([
      ["windows.chargeLabel"],
      ["decision.actorLabel"],
      ...centerTail,
    ]),
    ..._addVerticalChain([
      ["windows.dispatchLabel"],
      ["decision.actionLabel"],
      ...centerTail,
    ]),
    ..._addVerticalChain([
      ["windows.dispatchLabel"],
      ["decision.actionLabel"],
      ["windows.loadLabel"],
      ["equation.chargeLoss.label", "equation.dischargeLoss.label"],
      ["equation.chargeLoss.value", "equation.dischargeLoss.value"],
      ["copy.disclaimer"],
    ]),
    ..._getHorizontalOperatorRelations(),
  ];
}

function _getEquationRelations(): StockTextNeighbors[] {
  const labelIds = TERM_KEYS.map((key) => {
    return `equation.${key}.label`;
  });
  const valueRowIds = TERM_KEYS.flatMap((key, index) => {
    return index < 5
      ? [`equation.${key}.value`, `equation.${key}.operator`]
      : [`equation.${key}.value`];
  });
  const columnVertical = TERM_KEYS.flatMap((key, index) => {
    return [
      ..._addVerticalChain([
        [`equation.${key}.label`],
        [`equation.${key}.value`],
        ["copy.disclaimer"],
      ]),
      ...(index < 5
        ? _addVerticalChain([[`equation.${key}.operator`], ["copy.disclaimer"]])
        : []),
    ];
  });
  return [..._addRow(labelIds), ..._addRow(valueRowIds), ...columnVertical];
}

/**
 * Returns symmetric transitive horizontal and vertical clearance relations for
 * window headings, decision labels, equation terms, operators, and disclaimer.
 */
export function getBatteryClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return _mergeRelations([
    ..._addRow(["windows.chargeLabel", "windows.dispatchLabel"]),
    ..._addRow(["decision.actorLabel", "decision.actionLabel"]),
    ...(input.orientation === "vertical"
      ? _getVerticalWindowRelations()
      : _getHorizontalWindowRelations()),
    ..._getEquationRelations(),
  ]);
}
