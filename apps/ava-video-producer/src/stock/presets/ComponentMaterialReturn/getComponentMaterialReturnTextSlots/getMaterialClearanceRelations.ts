import { getMaterialItemsFromInput } from "../getMaterialItemsFromInput";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ComponentMaterialReturn.schema";

type RelationEdge = Readonly<{
  from: string;
  to: string;
  direction: "above" | "below" | "left" | "right";
}>;

function _pairVertical(top: string, bottom: string): RelationEdge[] {
  return [
    { from: top, to: bottom, direction: "below" },
    { from: bottom, to: top, direction: "above" },
  ];
}

function _pairHorizontal(left: string, right: string): RelationEdge[] {
  return [
    { from: left, to: right, direction: "right" },
    { from: right, to: left, direction: "left" },
  ];
}

function _getHeaderAndCaptionEdges(hasQuantities: boolean): RelationEdge[] {
  const base: RelationEdge[] = [
    ..._pairHorizontal("decision.actorLabel", "decision.actionLabel"),
    ..._pairVertical("decision.actorLabel", "copy.returned"),
    ..._pairVertical("decision.actorLabel", "copy.output"),
    ..._pairVertical("decision.actionLabel", "copy.output"),
    ..._pairVertical("decision.actionLabel", "copy.recycle"),
    ..._pairHorizontal("copy.returned", "copy.output"),
    ..._pairHorizontal("copy.output", "copy.recycle"),
    ..._pairVertical("copy.returned", "copy.reuse"),
    ..._pairVertical("copy.output", "copy.repair"),
    ..._pairHorizontal("copy.reuse", "copy.repair"),
    ..._pairVertical("copy.reuse", "copy.replacement"),
    ..._pairVertical("copy.recycle", "copy.residue"),
  ];
  if (!hasQuantities) {
    return base;
  }
  return [
    ...base,
    ..._pairHorizontal("copy.repair", "quantities.recycle"),
    ..._pairVertical("copy.recycle", "quantities.recycle"),
    ..._pairVertical("quantities.recycle", "copy.residue"),
    ..._pairVertical("copy.residue", "quantities.residue"),
    ..._pairHorizontal("copy.replacement", "copy.residue"),
    ..._pairVertical("quantities.returned", "quantities.replacement"),
    ..._pairHorizontal("quantities.returned", "quantities.assembled"),
  ];
}

function _getLegendAndFooterEdges(
  input: Readonly<Input>,
  hasQuantities: boolean,
): RelationEdge[] {
  const count = getMaterialItemsFromInput(input).length;
  const indices = Array.from({ length: count }, (_unused, index) => {
    return index;
  });
  const gridEdges = indices.flatMap((index) => {
    const right =
      index % 3 < 2 && index + 1 < count
        ? _pairHorizontal(`legend.${index}`, `legend.${index + 1}`)
        : [];
    const below =
      index + 3 < count
        ? _pairVertical(`legend.${index}`, `legend.${index + 3}`)
        : [];
    return [...right, ...below];
  });
  const topLegendEdges =
    hasQuantities && count > 0
      ? [
          ..._pairVertical("quantities.replacement", "legend.0"),
          ...(count > 1
            ? _pairVertical("quantities.assembled", "legend.1")
            : []),
        ]
      : [];
  const lastRowStart = Math.floor((count - 1) / 3) * 3;
  const lastRow = indices.filter((index) => {
    return index >= lastRowStart;
  });
  const footerTop = input.showMassEquation ? "massEquation" : "copy.disclaimer";
  const footerEdges = [
    ...lastRow.flatMap((index) => {
      return _pairVertical(`legend.${index}`, footerTop);
    }),
    ...(input.showMassEquation
      ? _pairVertical("massEquation", "copy.disclaimer")
      : []),
  ];
  return [...topLegendEdges, ...gridEdges, ...footerEdges];
}

function _collectBySlot(edges: readonly RelationEdge[]): StockTextNeighbors[] {
  const slotIds = [
    ...new Set(
      edges.map((edge) => {
        return edge.from;
      }),
    ),
  ];
  return slotIds.map((slotId) => {
    const matching = edges.filter((edge) => {
      return edge.from === slotId;
    });
    const pick = (direction: RelationEdge["direction"]) => {
      const targets = [
        ...new Set(
          matching
            .filter((edge) => {
              return edge.direction === direction;
            })
            .map((edge) => {
              return edge.to;
            }),
        ),
      ];
      return targets.length > 0 ? targets : undefined;
    };
    return {
      slotId,
      above: pick("above"),
      below: pick("below"),
      left: pick("left"),
      right: pick("right"),
    };
  });
}

/** Builds symmetric text-to-text clearance relations for material slots. */
export function getMaterialClearanceRelations(
  input: Readonly<Input>,
  hasQuantities: boolean,
): StockTextNeighbors[] {
  return _collectBySlot([
    ..._getHeaderAndCaptionEdges(hasQuantities),
    ..._getLegendAndFooterEdges(input, hasQuantities),
  ]);
}
