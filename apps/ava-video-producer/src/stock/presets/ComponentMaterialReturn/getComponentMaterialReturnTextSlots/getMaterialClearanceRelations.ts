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

function _pairVerticalChain(ids: readonly string[]): RelationEdge[] {
  return ids.flatMap((topId, topIndex) => {
    return ids.slice(topIndex + 1).flatMap((bottomId) => {
      return _pairVertical(topId, bottomId);
    });
  });
}

function _pairHorizontalChain(ids: readonly string[]): RelationEdge[] {
  return ids.flatMap((leftId, leftIndex) => {
    return ids.slice(leftIndex + 1).flatMap((rightId) => {
      return _pairHorizontal(leftId, rightId);
    });
  });
}

function _getColumnLegendIds(count: number, column: number): string[] {
  return Array.from({ length: count }, (_unused, index) => {
    return index;
  })
    .filter((index) => {
      return index % 3 === column;
    })
    .map((index) => {
      return `legend.${index}`;
    });
}

function _getVerticalColumnEdges(
  input: Readonly<Input>,
  hasQuantities: boolean,
): RelationEdge[] {
  const count = getMaterialItemsFromInput(input).length;
  const footer = [
    ...(input.showMassEquation ? ["massEquation"] : []),
    "copy.disclaimer",
  ];
  const leftColumn = [
    "decision.actorLabel",
    "copy.returned",
    "copy.reuse",
    "copy.replacement",
    ...(hasQuantities ? ["quantities.returned", "quantities.replacement"] : []),
    ..._getColumnLegendIds(count, 0),
    ...footer,
  ];
  const middleBody = [
    "copy.output",
    "copy.repair",
    ...(hasQuantities ? ["quantities.assembled"] : []),
    ..._getColumnLegendIds(count, 1),
    ...footer,
  ];
  const rightColumn = [
    "decision.actionLabel",
    "copy.recycle",
    ...(hasQuantities ? ["quantities.recycle"] : []),
    "copy.residue",
    ...(hasQuantities ? ["quantities.residue"] : []),
    ..._getColumnLegendIds(count, 2),
    ...footer,
  ];
  return [
    ..._pairVerticalChain(leftColumn),
    ..._pairVerticalChain(["decision.actorLabel", ...middleBody]),
    ..._pairVerticalChain(["decision.actionLabel", ...middleBody]),
    ..._pairVerticalChain(rightColumn),
  ];
}

function _getHorizontalRowEdges(
  input: Readonly<Input>,
  hasQuantities: boolean,
): RelationEdge[] {
  const count = getMaterialItemsFromInput(input).length;
  const rowCount = Math.ceil(count / 3);
  const legendRows = Array.from({ length: rowCount }, (_unused, row) => {
    const start = row * 3;
    return [0, 1, 2]
      .map((offset) => {
        return start + offset;
      })
      .filter((index) => {
        return index < count;
      })
      .map((index) => {
        return `legend.${index}`;
      });
  });
  return [
    ..._pairHorizontal("decision.actorLabel", "decision.actionLabel"),
    ..._pairHorizontalChain(["copy.returned", "copy.output", "copy.recycle"]),
    ..._pairHorizontalChain([
      "copy.reuse",
      "copy.repair",
      ...(hasQuantities ? ["quantities.recycle"] : []),
    ]),
    ..._pairHorizontal("copy.replacement", "copy.residue"),
    ...(hasQuantities
      ? [
          ..._pairHorizontal("quantities.returned", "quantities.assembled"),
          ..._pairHorizontal("quantities.replacement", "quantities.assembled"),
        ]
      : []),
    ...legendRows.flatMap(_pairHorizontalChain),
  ];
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

/**
 * Returns symmetric, transitive text-to-text clearance relations for
 * `component-material-return` slots across all item counts and toggles.
 */
export function getMaterialClearanceRelations(
  input: Readonly<Input>,
  hasQuantities: boolean,
): StockTextNeighbors[] {
  return _collectBySlot([
    ..._getVerticalColumnEdges(input, hasQuantities),
    ..._getHorizontalRowEdges(input, hasQuantities),
  ]);
}
