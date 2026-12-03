import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../RetailShelfReplenishment.schema";

type RelationEdge = Readonly<{
  first: string;
  second: string;
  axis: "vertical" | "horizontal";
}>;

function _createChainEdges(
  orderedIds: readonly string[],
  axis: "vertical" | "horizontal",
): RelationEdge[] {
  return orderedIds.flatMap((first, firstIndex) => {
    return orderedIds.slice(firstIndex + 1).map((second) => {
      return { first, second, axis };
    });
  });
}

function _getGoodIds(input: Readonly<Input>): string[] {
  return input.goods.flatMap((_good, index) => {
    return input.showQuantityLabels
      ? [`goods.${index}.label`, `goods.${index}.quantity`]
      : [`goods.${index}.label`];
  });
}

function _createSymmetricNeighbors(
  slotIds: readonly string[],
  edges: readonly RelationEdge[],
): StockTextNeighbors[] {
  return slotIds.map((slotId) => {
    const above = new Set<string>();
    const below = new Set<string>();
    const left = new Set<string>();
    const right = new Set<string>();
    edges.forEach((edge) => {
      if (edge.axis === "vertical") {
        if (edge.first === slotId) {
          below.add(edge.second);
        }
        if (edge.second === slotId) {
          above.add(edge.first);
        }
        return;
      }
      if (edge.first === slotId) {
        right.add(edge.second);
      }
      if (edge.second === slotId) {
        left.add(edge.first);
      }
    });
    return {
      slotId,
      above: [...above],
      below: [...below],
      left: [...left],
      right: [...right],
    };
  });
}

/** Returns symmetric transitive clearance relations for retail shelf slots. */
export function getShelfClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const goodIds = _getGoodIds(input);
  const leftColumn = [
    ...(input.showOrderSlip ? ["labels.order"] : []),
    "labels.delivery",
    ...goodIds,
    "labels.unit",
    "scenarioCaption",
  ];
  const rightColumn = ["labels.retailer", "labels.shopper", "scenarioCaption"];
  const allIds = [
    ...(input.showOrderSlip ? ["labels.order"] : []),
    ...goodIds,
    "labels.retailer",
    "labels.shopper",
    "labels.delivery",
    "labels.unit",
    "scenarioCaption",
  ];
  const horizontalEdges: RelationEdge[] = [
    ...(input.showOrderSlip
      ? [
          {
            first: "labels.order",
            second: "labels.retailer",
            axis: "horizontal" as const,
          },
        ]
      : []),
    { first: "labels.delivery", second: "labels.retailer", axis: "horizontal" },
    { first: "labels.unit", second: "labels.shopper", axis: "horizontal" },
  ];
  const edges = [
    ..._createChainEdges(leftColumn, "vertical"),
    ..._createChainEdges(rightColumn, "vertical"),
    ...horizontalEdges,
  ];
  return _createSymmetricNeighbors(allIds, edges);
}
