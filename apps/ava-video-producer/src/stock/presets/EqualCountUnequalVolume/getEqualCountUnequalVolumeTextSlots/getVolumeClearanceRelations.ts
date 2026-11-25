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

const RIGHT_COLUMN = [
  "copy.size",
  "measure.basisLabel",
  "groups.0.scaleMin",
  "groups.0.totalValue",
  "groups.1.scaleMin",
  "groups.1.totalValue",
  "copy.proxyNote",
  "copy.example",
] as const;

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

function _buildRightColumnRelations(): StockTextNeighbors[] {
  const rightOnly = RIGHT_COLUMN.filter((slotId) => {
    return (
      slotId !== "measure.basisLabel" &&
      slotId !== "copy.proxyNote" &&
      slotId !== "copy.example"
    );
  });
  return rightOnly.map((slotId) => {
    const index = RIGHT_COLUMN.indexOf(slotId);
    const horizontal: Partial<StockTextNeighbors> =
      slotId === "copy.size"
        ? { left: ["copy.count"] }
        : slotId === "groups.0.scaleMin"
          ? {
              left: ["groups.0.count", "groups.0.label"],
              right: ["groups.0.scaleMax"],
            }
          : slotId === "groups.1.scaleMin"
            ? {
                left: ["groups.1.count", "groups.1.label"],
                right: ["groups.1.scaleMax"],
              }
            : slotId === "groups.0.totalValue"
              ? { left: ["groups.0.totalLabel"] }
              : { left: ["groups.1.totalLabel"] };
    return {
      slotId,
      above: RIGHT_COLUMN.slice(0, index),
      below: RIGHT_COLUMN.slice(index + 1),
      ...horizontal,
    };
  });
}

function _buildCountAndScaleMaxRelations(): StockTextNeighbors[] {
  return [0, 1].flatMap((groupIndex) => {
    return [
      {
        slotId: `groups.${groupIndex}.count`,
        above: ["copy.count", "itemKind", "measure.basisLabel"],
        right: [
          `groups.${groupIndex}.label`,
          `groups.${groupIndex}.scaleMin`,
          `groups.${groupIndex}.scaleMax`,
        ],
        below: ["copy.proxyNote", "copy.example"],
      },
      {
        slotId: `groups.${groupIndex}.scaleMax`,
        above: ["copy.size", "measure.basisLabel"],
        left: [
          `groups.${groupIndex}.count`,
          `groups.${groupIndex}.label`,
          `groups.${groupIndex}.scaleMin`,
        ],
        below: [
          `groups.${groupIndex}.totalValue`,
          "copy.proxyNote",
          "copy.example",
        ],
      },
    ];
  });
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
    ..._buildCountAndScaleMaxRelations(),
    ..._buildItemPairRelations(input),
  ];
}
