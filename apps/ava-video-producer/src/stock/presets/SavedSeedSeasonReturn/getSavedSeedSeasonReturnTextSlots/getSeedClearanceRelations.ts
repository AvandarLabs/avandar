import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../SavedSeedSeasonReturn.schema";

type RelationEdge = Readonly<{
  first: string;
  second: string;
  axis: "vertical" | "horizontal";
}>;

const BALANCE_IDS = [
  "balanceLabels.currentUse",
  "balanceLabels.reserved",
  "balanceLabels.storageLoss",
  "balanceLabels.sown",
] as const;

const QUANTITY_IDS = [
  "quantities.0",
  "quantities.1",
  "quantities.2",
  "quantities.3",
] as const;

const HEADER_TO_COLUMN_LINKS: ReadonlyArray<readonly [string, number]> = [
  ["crop.label", 0],
  ["crop.label", 1],
  ["crop.unitLabel", 1],
  ["crop.unitLabel", 2],
  ["cultivator.label", 2],
  ["cultivator.label", 3],
];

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

function _getVerticalColumnChains(showQuantities: boolean): string[][] {
  return HEADER_TO_COLUMN_LINKS.map(([headerId, columnIndex]) => {
    const lowerIds = showQuantities
      ? [BALANCE_IDS[columnIndex], QUANTITY_IDS[columnIndex]]
      : [BALANCE_IDS[columnIndex]];
    return [
      "evidenceLabel",
      headerId,
      "cultivator.choiceLabel",
      "seasons.harvestLabel",
      ...lowerIds,
    ];
  });
}

/**
 * Declares symmetric transitive clearance relations between header, seasonal,
 * balance, and optional quantity slots for `saved-seed-season-return`.
 */
export function getSeedClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const slotIds = [
    "evidenceLabel",
    "crop.label",
    "crop.unitLabel",
    "cultivator.label",
    "cultivator.choiceLabel",
    "seasons.harvestLabel",
    ...BALANCE_IDS,
    ...(input.showQuantities ? QUANTITY_IDS : []),
  ];
  const edges: RelationEdge[] = [
    ..._createChainEdges(
      ["crop.label", "crop.unitLabel", "cultivator.label"],
      "horizontal",
    ),
    ..._createChainEdges(BALANCE_IDS, "horizontal"),
    ...(input.showQuantities
      ? _createChainEdges(QUANTITY_IDS, "horizontal")
      : []),
    ..._getVerticalColumnChains(input.showQuantities).flatMap((chain) => {
      return _createChainEdges(chain, "vertical");
    }),
  ];
  return _createSymmetricNeighbors(slotIds, edges);
}
