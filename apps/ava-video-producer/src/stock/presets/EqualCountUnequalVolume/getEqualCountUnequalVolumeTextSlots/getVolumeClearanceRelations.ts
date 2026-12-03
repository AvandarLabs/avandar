import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../EqualCountUnequalVolume.schema";

const LEFT_COLUMN = [
  "copy.count",
  "itemKind",
  "measure.basisLabel",
  "groups.0.label",
  "groups.0.totalLabel",
  "groups.1.label",
  "groups.1.totalLabel",
  "copy.proxyNote",
  "copy.example",
] as const;

const RIGHT_BANDS: ReadonlyArray<readonly string[]> = [
  ["copy.size"],
  ["measure.basisLabel"],
  ["groups.0.scaleMin", "groups.0.scaleMax"],
  ["groups.0.totalValue"],
  ["groups.1.scaleMin", "groups.1.scaleMax"],
  ["groups.1.totalValue"],
  ["copy.proxyNote"],
  ["copy.example"],
];

const RIGHT_BODY_SLOTS = [
  "groups.0.scaleMin",
  "groups.0.scaleMax",
  "groups.0.totalValue",
  "groups.1.scaleMin",
  "groups.1.scaleMax",
  "groups.1.totalValue",
] as const;

function _getLeftHorizontalNeighbors(
  slotId: (typeof LEFT_COLUMN)[number],
): Partial<StockTextNeighbors> {
  if (slotId === "copy.count") {
    return { right: ["copy.size"] };
  }
  if (slotId === "groups.0.label") {
    return {
      left: ["groups.0.count"],
      right: ["groups.0.scaleMin", "groups.0.scaleMax"],
    };
  }
  if (slotId === "groups.1.label") {
    return {
      left: ["groups.1.count"],
      right: ["groups.1.scaleMin", "groups.1.scaleMax"],
    };
  }
  if (slotId === "groups.0.totalLabel") {
    return { right: ["groups.0.totalValue"] };
  }
  if (slotId === "groups.1.totalLabel") {
    return { right: ["groups.1.totalValue"] };
  }
  return {};
}

function _buildLeftColumnRelations(): StockTextNeighbors[] {
  return LEFT_COLUMN.map((slotId, index) => {
    const extraAbove =
      slotId === "measure.basisLabel"
        ? ["copy.size"]
        : slotId === "copy.proxyNote" || slotId === "copy.example"
          ? ["copy.size", ...RIGHT_BODY_SLOTS]
          : [];
    const extraBelow = slotId === "measure.basisLabel" ? RIGHT_BODY_SLOTS : [];
    return {
      slotId,
      above: [...LEFT_COLUMN.slice(0, index), ...extraAbove],
      below: [...LEFT_COLUMN.slice(index + 1), ...extraBelow],
      ..._getLeftHorizontalNeighbors(slotId),
    };
  });
}

function _getRightHorizontalNeighbors(
  slotId: string,
): Partial<StockTextNeighbors> {
  if (slotId === "copy.size") {
    return { left: ["copy.count"] };
  }
  if (slotId === "groups.0.scaleMin") {
    return {
      left: ["groups.0.count", "groups.0.label"],
      right: ["groups.0.scaleMax"],
    };
  }
  if (slotId === "groups.1.scaleMin") {
    return {
      left: ["groups.1.count", "groups.1.label"],
      right: ["groups.1.scaleMax"],
    };
  }
  if (slotId === "groups.0.scaleMax") {
    return {
      left: ["groups.0.count", "groups.0.label", "groups.0.scaleMin"],
    };
  }
  if (slotId === "groups.1.scaleMax") {
    return {
      left: ["groups.1.count", "groups.1.label", "groups.1.scaleMin"],
    };
  }
  return slotId === "groups.0.totalValue"
    ? { left: ["groups.0.totalLabel"] }
    : { left: ["groups.1.totalLabel"] };
}

function _buildRightColumnRelations(): StockTextNeighbors[] {
  return RIGHT_BANDS.flatMap((band, bandIndex) => {
    const above = RIGHT_BANDS.slice(0, bandIndex).flat();
    const below = RIGHT_BANDS.slice(bandIndex + 1).flat();
    return band
      .filter((slotId) => {
        return (
          slotId !== "measure.basisLabel" &&
          slotId !== "copy.proxyNote" &&
          slotId !== "copy.example"
        );
      })
      .map((slotId) => {
        return {
          slotId,
          above,
          below,
          ..._getRightHorizontalNeighbors(slotId),
        };
      });
  });
}

function _buildCountRelations(): StockTextNeighbors[] {
  return [
    {
      slotId: "groups.0.count",
      above: ["copy.count", "itemKind", "measure.basisLabel"],
      right: ["groups.0.label", "groups.0.scaleMin", "groups.0.scaleMax"],
      below: ["groups.1.count", "copy.proxyNote", "copy.example"],
    },
    {
      slotId: "groups.1.count",
      above: ["copy.count", "itemKind", "measure.basisLabel", "groups.0.count"],
      right: ["groups.1.label", "groups.1.scaleMin", "groups.1.scaleMax"],
      below: ["copy.proxyNote", "copy.example"],
    },
  ];
}

function _buildItemPairRelations(input: Readonly<Input>): StockTextNeighbors[] {
  if (!input.showItemSizes) {
    return [];
  }
  return input.groups.flatMap((group, groupIndex) => {
    return group.items.flatMap((_item, itemIndex) => {
      const labelId = `groups.${groupIndex}.items.${itemIndex}.label`;
      const sizeId = `groups.${groupIndex}.items.${itemIndex}.size`;
      return [
        { slotId: labelId, right: [sizeId] },
        { slotId: sizeId, left: [labelId] },
      ];
    });
  });
}

/**
 * Builds transitive directional text-to-text clearance chains across every
 * coexisting `equal-count-unequal-volume` slot.
 */
export function getVolumeClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    ..._buildLeftColumnRelations(),
    ..._buildRightColumnRelations(),
    ..._buildCountRelations(),
    ..._buildItemPairRelations(input),
  ];
}
