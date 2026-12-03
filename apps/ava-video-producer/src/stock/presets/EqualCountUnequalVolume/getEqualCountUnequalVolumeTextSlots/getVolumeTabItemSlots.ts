import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  VOLUME_UNIT_HALF_STROKE,
  createVolumeNeighbor,
  getVolumeSlotDiagnostic,
} from "../EqualCountUnequalVolumeTextGeometry";
import { getByteLabelFromBytes } from "../getByteLabelFromBytes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  VolumeBuildContext,
  VolumeClearedSlotSpec,
} from "./getVolumeGroupSlots";

type BaseSlotCreator = (
  theme: ResolvedVideoTheme,
  spec: Readonly<
    Pick<
      VolumeClearedSlotSpec,
      | "slotId"
      | "fieldPath"
      | "text"
      | "x"
      | "y"
      | "width"
      | "fontSize"
      | "maxLines"
    >
  >,
) => WrappedTextSlot;

type TabItemSlotsOptions = {
  context: Readonly<VolumeBuildContext>;
  groupIndex: number;
  shelfY: number;
  createBaseSlot: BaseSlotCreator;
};

type TabLabelSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  itemY: number;
  groupIndex: number;
};

function _getTabBoundsAcrossPoses(
  context: Readonly<VolumeBuildContext>,
  baseSlot: WrappedTextSlot,
  itemY: number,
  groupIndex: number,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 365,
    height: 34,
    radius: context.metrics.tabCornerRadius,
    stroke: VOLUME_UNIT_HALF_STROKE,
    top: itemY - 15,
  });
  const tabInterior: StockTextRectangle = {
    x: 55 + VOLUME_UNIT_HALF_STROKE + inset,
    y: itemY - 15 + VOLUME_UNIT_HALF_STROKE,
    width: Math.max(0.01, 365 - 2 * VOLUME_UNIT_HALF_STROKE - 2 * inset),
    height: Math.max(0.01, 34 - 2 * VOLUME_UNIT_HALF_STROKE),
  };
  return context.timeline.reduce<StockTextRectangle>((bounds, pose) => {
    const shiftX = pose.groupTabX[groupIndex] - 55;
    return getIntersectedStockBounds(bounds, {
      x: -shiftX,
      y: 0,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, tabInterior);
}

function _createTabLabelSlot(
  options: Readonly<TabItemSlotsOptions>,
  spec: Readonly<TabLabelSpec>,
): WrappedTextSlot {
  const baseSlot = options.createBaseSlot(options.context.theme, {
    ...spec,
    fontSize: 12,
    maxLines: 2,
  });
  return {
    ...baseSlot,
    availableBounds: _getTabBoundsAcrossPoses(
      options.context,
      baseSlot,
      spec.itemY,
      spec.groupIndex,
    ),
    ...getVolumeSlotDiagnostic({
      theme: options.context.theme,
      boxNeighbor: createVolumeNeighbor(
        `groups.${spec.groupIndex}.tab`,
        "sketch.box",
      ),
      shapeNeighbor: createVolumeNeighbor(
        `groups.${spec.groupIndex}.connector`,
        "sketch.shape",
      ),
      motionNeighbor: createVolumeNeighbor(
        `groups.${spec.groupIndex}.align`,
        "motion.travel.easing",
      ),
      motionKinds: ["travel"],
    }),
  };
}

/**
 * Declares every moving `CountTab` item label and conditional size slot for
 * one shelf group in `equal-count-unequal-volume`.
 */
export function getVolumeTabItemSlots(
  options: Readonly<TabItemSlotsOptions>,
): WrappedTextSlot[] {
  const { context, groupIndex, shelfY } = options;
  const group = context.input.groups[groupIndex];
  return group.items.flatMap((item, itemIndex) => {
    const itemY = shelfY + 62 + itemIndex * 39;
    const labelSlot = _createTabLabelSlot(options, {
      slotId: `groups.${groupIndex}.items.${itemIndex}.label`,
      fieldPath: ["groups", groupIndex, "items", itemIndex, "label"],
      text: item.label,
      x: 65,
      y: itemY - 1,
      width: 220,
      itemY,
      groupIndex,
    });
    if (!context.input.showItemSizes) {
      return [labelSlot];
    }
    const sizeSlot = _createTabLabelSlot(options, {
      slotId: `groups.${groupIndex}.items.${itemIndex}.size`,
      fieldPath: ["groups", groupIndex, "items", itemIndex, "bytes"],
      text: getByteLabelFromBytes({
        bytes: item.bytes,
        displayUnit: context.input.measure.displayUnit,
      }),
      x: 280,
      y: itemY,
      width: 130,
      itemY,
      groupIndex,
    });
    return [labelSlot, sizeSlot];
  });
}
