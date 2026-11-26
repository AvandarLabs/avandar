import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../SavedSeedSeasonReturn.schema";

const BALANCE_IDS = [
  "balanceLabels.currentUse",
  "balanceLabels.reserved",
  "balanceLabels.storageLoss",
  "balanceLabels.sown",
] as const;

const HEADER_RELATIONS: readonly StockTextNeighbors[] = [
  {
    slotId: "evidenceLabel",
    below: ["crop.label", "crop.unitLabel", "cultivator.label"],
  },
  {
    slotId: "crop.label",
    above: ["evidenceLabel"],
    right: ["crop.unitLabel"],
    below: ["cultivator.choiceLabel"],
  },
  {
    slotId: "crop.unitLabel",
    above: ["evidenceLabel"],
    left: ["crop.label"],
    right: ["cultivator.label"],
    below: ["cultivator.choiceLabel"],
  },
  {
    slotId: "cultivator.label",
    above: ["evidenceLabel"],
    left: ["crop.unitLabel"],
    below: ["cultivator.choiceLabel"],
  },
  {
    slotId: "cultivator.choiceLabel",
    above: ["crop.label", "crop.unitLabel", "cultivator.label"],
    below: ["seasons.harvestLabel"],
  },
  {
    slotId: "seasons.harvestLabel",
    above: ["cultivator.choiceLabel"],
    below: [...BALANCE_IDS],
  },
];

function _getQuantityRelations(showQuantities: boolean): StockTextNeighbors[] {
  if (!showQuantities) {
    return [];
  }
  return BALANCE_IDS.map((balanceId, index): StockTextNeighbors => {
    return {
      slotId: `quantities.${index}`,
      above: [balanceId],
      ...(index > 0 ? { left: [`quantities.${index - 1}`] } : {}),
      ...(index < BALANCE_IDS.length - 1
        ? { right: [`quantities.${index + 1}`] }
        : {}),
    };
  });
}

/**
 * Declares symmetric directional clearance relations between header, seasonal,
 * balance, and optional quantity slots for `saved-seed-season-return`.
 */
export function getSeedClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    ...HEADER_RELATIONS,
    ...BALANCE_IDS.map((slotId, index): StockTextNeighbors => {
      return {
        slotId,
        above: ["seasons.harvestLabel"],
        ...(index > 0 ? { left: [BALANCE_IDS[index - 1]] } : {}),
        ...(index < BALANCE_IDS.length - 1
          ? { right: [BALANCE_IDS[index + 1]] }
          : {}),
        ...(input.showQuantities ? { below: [`quantities.${index}`] } : {}),
      };
    }),
    ..._getQuantityRelations(input.showQuantities),
  ];
}
