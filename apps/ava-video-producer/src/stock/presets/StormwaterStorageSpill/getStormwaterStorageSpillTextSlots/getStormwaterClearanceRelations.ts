import { getStormwaterDestinationOrder } from "../StormwaterStorageSpillTextGeometry";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../StormwaterStorageSpill.schema";

type StormwaterSlotGroups = Readonly<{
  physicalKeyIds: readonly string[];
  captionColumns: ReadonlyArray<readonly string[]>;
  allCaptionIds: readonly string[];
  footerIds: readonly string[];
}>;

function _buildSlotGroups(input: Readonly<Input>): StormwaterSlotGroups {
  const order = getStormwaterDestinationOrder(input.overflowSide);
  const physicalKeyIds =
    input.overflowSide === "left"
      ? [
          "keys.physical.overflow",
          "keys.physical.infiltration",
          "keys.physical.detained",
          "keys.physical.discharge",
        ]
      : [
          "keys.physical.infiltration",
          "keys.physical.detained",
          "keys.physical.discharge",
          "keys.physical.overflow",
        ];
  const captionColumns = order.map((destination) => {
    return [
      `keys.caption.${destination}`,
      `copy.${destination}`,
      `destinations.${destination}.amount`,
    ];
  });
  return {
    physicalKeyIds,
    captionColumns,
    allCaptionIds: captionColumns.flat(),
    footerIds: input.showBalance
      ? ["balance", "copy.disclaimer"]
      : ["copy.disclaimer"],
  };
}

function _getHeaderAndUpperRelations(
  groups: StormwaterSlotGroups,
): StockTextNeighbors[] {
  const upperBand = ["copy.capacity", "detentionCapacityM3", "copy.inflow"];
  const lowerAll = [
    ...groups.physicalKeyIds,
    ...groups.allCaptionIds,
    ...groups.footerIds,
  ];
  return [
    {
      slotId: "boundary.locationLabel",
      right: ["boundary.periodLabel"],
      below: ["decision.actorLabel", ...upperBand, ...lowerAll],
    },
    {
      slotId: "boundary.periodLabel",
      left: ["boundary.locationLabel"],
      below: ["decision.actionLabel", ...upperBand, ...lowerAll],
    },
    {
      slotId: "decision.actorLabel",
      above: ["boundary.locationLabel"],
      right: ["decision.actionLabel"],
      below: [...upperBand, ...lowerAll],
    },
    {
      slotId: "decision.actionLabel",
      above: ["boundary.periodLabel"],
      left: ["decision.actorLabel"],
      below: [...upperBand, ...lowerAll],
    },
    {
      slotId: "copy.capacity",
      above: ["boundary.locationLabel", "decision.actorLabel"],
      right: ["copy.inflow"],
      below: ["detentionCapacityM3", ...lowerAll],
    },
    {
      slotId: "detentionCapacityM3",
      above: ["boundary.locationLabel", "decision.actorLabel", "copy.capacity"],
      right: ["copy.inflow"],
      below: lowerAll,
    },
    {
      slotId: "copy.inflow",
      above: ["boundary.periodLabel", "decision.actionLabel"],
      left: ["copy.capacity", "detentionCapacityM3"],
      below: lowerAll,
    },
  ];
}

function _getPhysicalAndCaptionRelations(
  groups: StormwaterSlotGroups,
): StockTextNeighbors[] {
  const upperAll = [
    "boundary.locationLabel",
    "boundary.periodLabel",
    "decision.actorLabel",
    "decision.actionLabel",
    "copy.capacity",
    "detentionCapacityM3",
    "copy.inflow",
  ];
  const physicalRelations = groups.physicalKeyIds.map((slotId, index) => {
    return {
      slotId,
      above: upperAll,
      left: groups.physicalKeyIds.slice(0, index),
      right: groups.physicalKeyIds.slice(index + 1),
      below: [...groups.allCaptionIds, ...groups.footerIds],
    };
  });
  const captionRelations = groups.captionColumns.flatMap((column, index) => {
    const [keyId, labelId, amountId] = column;
    const leftColumns = groups.captionColumns.slice(0, index).flat();
    const rightColumns = groups.captionColumns.slice(index + 1).flat();
    const aboveAll = [...upperAll, ...groups.physicalKeyIds];
    return [
      {
        slotId: keyId,
        above: aboveAll,
        left: leftColumns,
        right: [labelId, amountId, ...rightColumns],
        below: groups.footerIds,
      },
      {
        slotId: labelId,
        above: aboveAll,
        left: [...leftColumns, keyId],
        right: rightColumns,
        below: [amountId, ...groups.footerIds],
      },
      {
        slotId: amountId,
        above: [...aboveAll, labelId],
        left: [...leftColumns, keyId],
        right: rightColumns,
        below: groups.footerIds,
      },
    ];
  });
  return [...physicalRelations, ...captionRelations];
}

/**
 * Builds symmetric transitive text-to-text clearance relations across every
 * coexisting `stormwater-storage-spill` header, capacity, key, destination,
 * and footer slot.
 */
export function getStormwaterClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const groups = _buildSlotGroups(input);
  const aboveFooter = [
    "boundary.locationLabel",
    "boundary.periodLabel",
    "decision.actorLabel",
    "decision.actionLabel",
    "copy.capacity",
    "detentionCapacityM3",
    "copy.inflow",
    ...groups.physicalKeyIds,
    ...groups.allCaptionIds,
  ];
  return [
    ..._getHeaderAndUpperRelations(groups),
    ..._getPhysicalAndCaptionRelations(groups),
    ...(input.showBalance
      ? [
          {
            slotId: "balance",
            above: aboveFooter,
            below: ["copy.disclaimer"],
          },
          {
            slotId: "copy.disclaimer",
            above: [...aboveFooter, "balance"],
          },
        ]
      : [{ slotId: "copy.disclaimer", above: aboveFooter }]),
  ];
}
