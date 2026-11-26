import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../BatteryDispatchBalance.schema";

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

function _addVertical(
  upper: string,
  lower: string,
): readonly StockTextNeighbors[] {
  return [
    { slotId: upper, below: [lower] },
    { slotId: lower, above: [upper] },
  ];
}

function _mergeRelations(
  entries: readonly StockTextNeighbors[],
): StockTextNeighbors[] {
  const buckets = new Map<
    string,
    {
      above: Set<string>;
      below: Set<string>;
      left: Set<string>;
      right: Set<string>;
    }
  >();
  entries.forEach((entry) => {
    const existing = buckets.get(entry.slotId) ?? {
      above: new Set<string>(),
      below: new Set<string>(),
      left: new Set<string>(),
      right: new Set<string>(),
    };
    buckets.set(entry.slotId, existing);
    (entry.above ?? []).forEach((id) => {
      existing.above.add(id);
    });
    (entry.below ?? []).forEach((id) => {
      existing.below.add(id);
    });
    (entry.left ?? []).forEach((id) => {
      existing.left.add(id);
    });
    (entry.right ?? []).forEach((id) => {
      existing.right.add(id);
    });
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

function _getOrientationWindowRelations(
  orientation: Input["orientation"],
): StockTextNeighbors[] {
  if (orientation === "vertical") {
    return [
      ..._addRow(["windows.sourceLabel", "copy.capacity"]),
      ..._addRow(["windows.sourceLabel", "battery.capacityKwh"]),
      ..._addVertical("decision.actorLabel", "windows.sourceLabel"),
      ..._addVertical("decision.actionLabel", "copy.capacity"),
      ..._addVertical("copy.capacity", "battery.capacityKwh"),
      ..._addVertical("copy.capacity", "windows.loadLabel"),
      ..._addVertical("battery.capacityKwh", "windows.loadLabel"),
      ..._addVertical("windows.sourceLabel", "copy.unit"),
      ..._addVertical("windows.loadLabel", "equation.delivered.label"),
      ..._addVertical("windows.loadLabel", "equation.chargeLoss.label"),
      ..._addVertical("windows.loadLabel", "equation.dischargeLoss.label"),
    ];
  }
  return [
    ..._addRow([
      "windows.sourceLabel",
      "battery.capacityKwh",
      "windows.loadLabel",
    ]),
    ..._addVertical("decision.actorLabel", "windows.sourceLabel"),
    ..._addVertical("decision.actorLabel", "copy.capacity"),
    ..._addVertical("decision.actionLabel", "copy.capacity"),
    ..._addVertical("decision.actionLabel", "windows.loadLabel"),
    ..._addVertical("copy.capacity", "battery.capacityKwh"),
    ..._addVertical("windows.sourceLabel", "copy.unit"),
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
      ..._addVertical(`equation.${key}.label`, `equation.${key}.value`),
      ..._addVertical(`equation.${key}.value`, "copy.disclaimer"),
      ...(index < 5
        ? _addVertical(`equation.${key}.operator`, "copy.disclaimer")
        : []),
    ];
  });
  return [
    ..._addRow(labelIds),
    ..._addRow(valueRowIds),
    ..._addVertical("copy.unit", "equation.initialStored.label"),
    ..._addVertical("copy.unit", "equation.chargeInput.label"),
    ...columnVertical,
  ];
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
    ..._addVertical("windows.chargeLabel", "decision.actorLabel"),
    ..._addVertical("windows.dispatchLabel", "decision.actionLabel"),
    ..._getOrientationWindowRelations(input.orientation),
    ..._getEquationRelations(),
  ]);
}
