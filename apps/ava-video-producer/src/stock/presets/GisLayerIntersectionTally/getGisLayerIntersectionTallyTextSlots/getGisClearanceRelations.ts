import type { StockTextClearanceRelation } from "../../../primitives/stockTextSlots";
import type { Input } from "../GisLayerIntersectionTally.schema";

function _pair(
  first: string,
  second: string,
  relation: "left-of" | "above",
): StockTextClearanceRelation[] {
  const inverse = relation === "left-of" ? "right-of" : "below";
  return [
    { slotId: first, relation, otherSlotId: second },
    { slotId: second, relation: inverse, otherSlotId: first },
  ];
}

function _chainVertical(
  slotIds: readonly string[],
): StockTextClearanceRelation[] {
  return slotIds.flatMap((slotId, index) => {
    return slotIds.slice(index + 1).flatMap((belowSlotId) => {
      return _pair(slotId, belowSlotId, "above");
    });
  });
}

function _getHouseholdCaptionRelations(
  count: number,
  operationSlotId: string,
): StockTextClearanceRelation[] {
  const indices = Array.from({ length: count }, (_value, index) => {
    return `households.${index}.index`;
  });
  const labels = Array.from({ length: count }, (_value, index) => {
    return `households.${index}.label`;
  });
  const rowHorizontal = indices.flatMap((indexSlot, index) => {
    return _pair(indexSlot, labels[index], "left-of");
  });
  return [
    ..._pair(operationSlotId, indices[0], "above"),
    ..._pair(operationSlotId, labels[0], "above"),
    ..._chainVertical(indices),
    ..._chainVertical(labels),
    ...rowHorizontal,
  ];
}

/** Declares symmetric text-to-text clearance relations for GIS labels. */
export function getGisClearanceRelations(
  input: Readonly<Input>,
): StockTextClearanceRelation[] {
  const operationSlotId =
    input.operation === "intersection"
      ? "copy.intersection"
      : "copy.difference";
  const measureSlotId = `copy.${input.measure}`;
  return [
    ..._pair("copy.context", operationSlotId, "above"),
    ..._pair(operationSlotId, "layers.0.label", "above"),
    ..._pair(operationSlotId, "layers.1.label", "above"),
    ..._pair("layers.0.label", "layers.1.label", "left-of"),
    ..._pair("layers.0.label", "copy.selected", "above"),
    ..._pair("layers.1.label", "copy.total", "above"),
    ..._pair("copy.selected", "copy.total", "left-of"),
    ..._pair("copy.selected", "tally.ratio", "above"),
    ..._pair("copy.selected", measureSlotId, "above"),
    ..._pair("copy.total", measureSlotId, "above"),
    ..._pair("tally.ratio", measureSlotId, "left-of"),
    ..._getHouseholdCaptionRelations(input.households.length, operationSlotId),
  ];
}
