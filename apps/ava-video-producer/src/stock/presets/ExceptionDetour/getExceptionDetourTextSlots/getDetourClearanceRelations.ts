import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ExceptionDetour.schema";

function _getBelowMidRelations(): StockTextNeighbors[] {
  return [
    {
      slotId: "pathLabels.standard",
      above: ["rule.label"],
      right: ["rule.outcome"],
      below: ["pathLabels.exception", "caseLabel"],
    },
    {
      slotId: "rule.outcome",
      above: ["rule.label"],
      left: ["pathLabels.standard"],
      below: ["exception.outcome", "caseLabel"],
    },
    {
      slotId: "exception.condition",
      above: ["rule.label"],
      right: ["pathLabels.exception", "exception.outcome"],
      below: ["caseLabel"],
    },
    {
      slotId: "pathLabels.exception",
      above: ["rule.label", "pathLabels.standard"],
      left: ["exception.condition"],
      right: ["exception.outcome"],
      below: ["caseLabel"],
    },
    {
      slotId: "exception.outcome",
      above: ["rule.label", "rule.outcome"],
      left: ["exception.condition", "pathLabels.exception"],
      below: ["caseLabel"],
    },
  ];
}

function _getAboveMidRelations(): StockTextNeighbors[] {
  return [
    {
      slotId: "exception.condition",
      above: ["rule.label"],
      right: ["pathLabels.exception", "exception.outcome"],
      below: ["caseLabel"],
    },
    {
      slotId: "pathLabels.exception",
      above: ["rule.label"],
      left: ["exception.condition"],
      right: ["exception.outcome"],
      below: ["pathLabels.standard", "caseLabel"],
    },
    {
      slotId: "exception.outcome",
      above: ["rule.label"],
      left: ["exception.condition", "pathLabels.exception"],
      below: ["rule.outcome", "caseLabel"],
    },
    {
      slotId: "pathLabels.standard",
      above: ["rule.label", "pathLabels.exception"],
      right: ["rule.outcome"],
      below: ["caseLabel"],
    },
    {
      slotId: "rule.outcome",
      above: ["rule.label", "exception.outcome"],
      left: ["pathLabels.standard"],
      below: ["caseLabel"],
    },
  ];
}

/**
 * Builds symmetric transitive text-to-text clearance relations across all
 * seven `exception-detour` slots for the selected `detourSide`.
 */
export function getDetourClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const middleRelations =
    input.detourSide === "above"
      ? _getAboveMidRelations()
      : _getBelowMidRelations();
  return [
    {
      slotId: "rule.label",
      below: [
        "rule.outcome",
        "pathLabels.standard",
        "pathLabels.exception",
        "exception.condition",
        "exception.outcome",
        "caseLabel",
      ],
    },
    ...middleRelations,
    {
      slotId: "caseLabel",
      above: [
        "rule.label",
        "rule.outcome",
        "pathLabels.standard",
        "pathLabels.exception",
        "exception.condition",
        "exception.outcome",
      ],
    },
  ];
}
