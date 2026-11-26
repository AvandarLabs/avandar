import { CONTEXT_FIELDS } from "../CONTEXT_FIELDS.constants";
import { getComparisonFromInput } from "../getComparisonFromInput";
import type { StockTextClearanceRelation } from "../../../primitives/stockTextSlots";
import type { Input } from "../ChargeReferenceAlignment.schema";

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

function _getHeaderAndContextRelations(
  statusSlotId: string,
): StockTextClearanceRelation[] {
  const copySlots = CONTEXT_FIELDS.map(([_field, copyKey]) => {
    return `copy.${copyKey}`;
  });
  return [
    ..._pair("copy.invoice", "copy.reference", "left-of"),
    ..._pair("copy.invoice", copySlots[0], "above"),
    ..._pair("copy.reference", "reference.sourceLabel", "above"),
    ..._chainVertical([...copySlots, statusSlotId, "money.currencyLabel"]),
    ..._pair(statusSlotId, "reference.sourceLabel", "left-of"),
    ..._pair("money.currencyLabel", "reference.sourceLabel", "left-of"),
  ];
}

function _getRulerAndFooterRelations(
  isMatched: boolean,
  hasDifference: boolean,
): StockTextClearanceRelation[] {
  const rulerRelations = isMatched
    ? _chainVertical([
        "money.currencyLabel",
        "rulers.0.amount",
        "rulers.1.amount",
      ])
    : [
        ..._pair("money.currencyLabel", "rulers.0.amount", "above"),
        ..._pair("reference.sourceLabel", "rulers.1.amount", "above"),
        ..._pair("rulers.0.amount", "rulers.1.amount", "left-of"),
      ];
  if (!hasDifference) {
    return [
      ...rulerRelations,
      ..._pair("rulers.0.amount", "copy.review", "above"),
      ..._pair("rulers.1.amount", "copy.review", "above"),
      ..._pair("copy.review", "copy.example", "above"),
    ];
  }
  return [
    ...rulerRelations,
    ..._pair("rulers.1.amount", "copy.difference", "above"),
    ..._pair("reference.sourceLabel", "comparison.difference", "above"),
    ..._pair("copy.difference", "comparison.difference", "left-of"),
    ..._pair("copy.difference", "copy.review", "above"),
    ..._pair("comparison.difference", "copy.review", "above"),
    ..._pair("copy.review", "copy.example", "above"),
  ];
}

/** Declares symmetric text-to-text clearance relations for charge alignment. */
export function getChargeClearanceRelations(
  input: Readonly<Input>,
): StockTextClearanceRelation[] {
  const { isMatched } = getComparisonFromInput(input);
  const statusSlotId = isMatched ? "copy.matched" : "copy.unmatched";
  const hasDifference = isMatched && input.showDifference;
  return [
    ..._getHeaderAndContextRelations(statusSlotId),
    ..._getRulerAndFooterRelations(isMatched, hasDifference),
  ];
}
