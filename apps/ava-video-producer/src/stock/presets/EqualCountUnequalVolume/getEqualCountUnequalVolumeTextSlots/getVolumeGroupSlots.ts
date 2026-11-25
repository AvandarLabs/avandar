import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  VOLUME_UNIT_HALF_STROKE,
  createVolumeNeighbor,
  getVolumeSlotDiagnostic,
  type VolumeFramePose,
  type VolumeThemeMetrics,
} from "../EqualCountUnequalVolumeTextGeometry";
import { getByteLabelFromBytes } from "../getByteLabelFromBytes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../EqualCountUnequalVolume.schema";

/** Shared context for `equal-count-unequal-volume` slot builders. */
export type VolumeBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly VolumeFramePose[];
  metrics: VolumeThemeMetrics;
};

/** Specification for one cleared non-tab volume slot. */
export type VolumeClearedSlotSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  isSlotVisible: (pose: Readonly<VolumeFramePose>) => boolean;
  boxNeighborId?: string;
  shapeNeighborId?: string;
  motionNeighborId?: string;
  motionKinds?: ReadonlyArray<"travel" | "reveal">;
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

type GroupSlotBuilderOptions = {
  context: Readonly<VolumeBuildContext>;
  groupIndex: number;
  shelfY: number;
  createBaseSlot: (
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
  createClearedSlot: (
    context: Readonly<VolumeBuildContext>,
    spec: Readonly<VolumeClearedSlotSpec>,
  ) => WrappedTextSlot;
};

function _isAlwaysVisible(): boolean {
  return true;
}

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
  options: Readonly<GroupSlotBuilderOptions>,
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

function _buildGroupHeaderSlots(
  options: Readonly<GroupSlotBuilderOptions>,
): WrappedTextSlot[] {
  const { context, groupIndex, shelfY, createClearedSlot } = options;
  const group = context.input.groups[groupIndex];
  return [
    createClearedSlot(context, {
      slotId: `groups.${groupIndex}.label`,
      fieldPath: ["groups", groupIndex, "label"],
      text: group.label,
      x: 55,
      y: shelfY,
      width: 375,
      fontSize: 14,
      maxLines: 2,
      isSlotVisible: _isAlwaysVisible,
      boxNeighborId: `groups.${groupIndex}.tab`,
      shapeNeighborId: `groups.${groupIndex}.scale`,
      motionNeighborId: `groups.${groupIndex}.align`,
      motionKinds: ["travel"],
    }),
    createClearedSlot(context, {
      slotId: `groups.${groupIndex}.count`,
      fieldPath: ["groups", groupIndex, "items"],
      text: `${group.items.length}`,
      x: 25,
      y: shelfY,
      width: 25,
      fontSize: 16,
      maxLines: 1,
      isSlotVisible: _isAlwaysVisible,
      boxNeighborId: `groups.${groupIndex}.tab`,
      motionNeighborId: `groups.${groupIndex}.align`,
      motionKinds: ["travel"],
    }),
  ];
}

function _buildGroupScaleSlots(
  options: Readonly<GroupSlotBuilderOptions>,
): WrappedTextSlot[] {
  const { context, groupIndex, shelfY, createClearedSlot } = options;
  const { measure } = context.input;
  return [
    createClearedSlot(context, {
      slotId: `groups.${groupIndex}.scaleMin`,
      fieldPath: ["measure", "displayUnit"],
      text: `0 ${measure.displayUnit}`,
      x: 440,
      y: shelfY + 19,
      width: 120,
      fontSize: 12,
      maxLines: 1,
      isSlotVisible: _isAlwaysVisible,
      shapeNeighborId: `groups.${groupIndex}.scale`,
      motionNeighborId: `groups.${groupIndex}.unfold`,
      motionKinds: ["travel"],
    }),
    createClearedSlot(context, {
      slotId: `groups.${groupIndex}.scaleMax`,
      fieldPath: ["measure", "scaleMaximumBytes"],
      text: getByteLabelFromBytes({
        bytes: measure.scaleMaximumBytes,
        displayUnit: measure.displayUnit,
      }),
      x: 790,
      y: shelfY + 19,
      width: 110,
      fontSize: 12,
      maxLines: 1,
      isSlotVisible: _isAlwaysVisible,
      shapeNeighborId: `groups.${groupIndex}.scale`,
      motionNeighborId: `groups.${groupIndex}.unfold`,
      motionKinds: ["travel"],
    }),
  ];
}

function _buildGroupItemSlots(
  options: Readonly<GroupSlotBuilderOptions>,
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

function _isTotalVisible(pose: Readonly<VolumeFramePose>): boolean {
  return pose.totalVisible;
}

function _buildGroupTotalSlots(
  options: Readonly<GroupSlotBuilderOptions>,
): WrappedTextSlot[] {
  const { context, groupIndex, shelfY, createClearedSlot } = options;
  const group = context.input.groups[groupIndex];
  const totalBytes = group.items.reduce((sum, item) => {
    return sum + item.bytes;
  }, 0);
  const totalText = getByteLabelFromBytes({
    bytes: totalBytes,
    displayUnit: context.input.measure.displayUnit,
  });
  return [
    createClearedSlot(context, {
      slotId: `groups.${groupIndex}.totalLabel`,
      fieldPath: ["copy", "total"],
      text: context.input.copy.total,
      x: 55,
      y: shelfY + 178,
      width: 370,
      fontSize: 12,
      maxLines: 1,
      isSlotVisible: _isTotalVisible,
      boxNeighborId: `groups.${groupIndex}.tab`,
      shapeNeighborId: `groups.${groupIndex}.scale`,
      motionNeighborId: `groups.${groupIndex}.total`,
      motionKinds: ["travel", "reveal"],
    }),
    createClearedSlot(context, {
      slotId: `groups.${groupIndex}.totalValue`,
      fieldPath: ["groups", groupIndex, "items"],
      text: totalText,
      x: 440,
      y: shelfY + 178,
      width: 460,
      fontSize: 12,
      maxLines: 1,
      isSlotVisible: _isTotalVisible,
      shapeNeighborId: `groups.${groupIndex}.scale`,
      motionNeighborId: `groups.${groupIndex}.total`,
      motionKinds: ["travel", "reveal"],
    }),
  ];
}

/**
 * Declares every header, scale, tab-item, and total slot for one shelf group
 * in `equal-count-unequal-volume`.
 */
export function getVolumeGroupSlots(
  options: Readonly<GroupSlotBuilderOptions>,
): WrappedTextSlot[] {
  return [
    ..._buildGroupHeaderSlots(options),
    ..._buildGroupScaleSlots(options),
    ..._buildGroupItemSlots(options),
    ..._buildGroupTotalSlots(options),
  ];
}
