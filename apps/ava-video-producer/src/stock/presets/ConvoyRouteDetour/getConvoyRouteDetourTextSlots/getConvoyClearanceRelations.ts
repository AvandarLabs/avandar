import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ConvoyRouteDetour.schema";

function _getHorizontalChain(
  orderedSlotIds: readonly string[],
): StockTextNeighbors[] {
  return orderedSlotIds.map((slotId, index) => {
    return {
      slotId,
      left: orderedSlotIds.slice(0, index),
      right: orderedSlotIds.slice(index + 1),
    };
  });
}

function _mergeRelations(
  relations: readonly StockTextNeighbors[],
): StockTextNeighbors[] {
  const grouped = new Map<string, StockTextNeighbors>();
  relations.forEach((relation) => {
    const existing = grouped.get(relation.slotId);
    grouped.set(relation.slotId, {
      slotId: relation.slotId,
      above: [...(existing?.above ?? []), ...(relation.above ?? [])],
      below: [...(existing?.below ?? []), ...(relation.below ?? [])],
      left: [...(existing?.left ?? []), ...(relation.left ?? [])],
      right: [...(existing?.right ?? []), ...(relation.right ?? [])],
    });
  });
  return [...grouped.values()];
}

/**
 * Returns symmetric transitive text-to-text clearance relations across the
 * scenario header, top location rail, and bottom obstruction/route label rail.
 */
export function getConvoyClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const topRow = [
    "copy.index.0",
    "locations.depotLabel",
    "copy.index.1",
    "locations.destinationLabel",
    "copy.index.2",
    "locations.junctionLabel",
  ];
  const bottomRow = [
    "obstruction.label",
    ...(input.showRouteLabels ? ["routes.0.label", "routes.1.label"] : []),
  ];
  const headerVertical: StockTextNeighbors[] = [
    { slotId: "scenarioCaption", below: [...topRow, ...bottomRow] },
    ...topRow.map((slotId) => {
      return { slotId, above: ["scenarioCaption"], below: bottomRow };
    }),
    ...bottomRow.map((slotId) => {
      return { slotId, above: ["scenarioCaption", ...topRow] };
    }),
  ];
  return _mergeRelations([
    ...headerVertical,
    ..._getHorizontalChain(topRow),
    ..._getHorizontalChain(bottomRow),
  ]);
}
