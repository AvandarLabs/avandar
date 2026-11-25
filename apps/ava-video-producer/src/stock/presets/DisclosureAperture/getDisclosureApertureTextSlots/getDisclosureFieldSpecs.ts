import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  DISCLOSURE_UNIT_HALF_STROKE,
  type DisclosureCopyPose,
  type DisclosureCopySchedule,
  type DisclosureFramePose,
} from "../DisclosureApertureTextGeometry";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { DisclosureBuildContext } from "./getDisclosureCopySlots";

/** Anchored label or value specification inside one disclosure field row. */
export type DisclosureFieldSlotSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
};

type RowBoundsOptions = {
  baseSlot: WrappedTextSlot;
  rowX: number;
  rowY: number;
  fieldRadius: number;
  documentRadius: number;
};

function _getCopyOuterBox(
  copy: Readonly<DisclosureCopyPose>,
): StockObstacleBox {
  return {
    xMin: copy.x + 10 - DISCLOSURE_UNIT_HALF_STROKE,
    xMax: copy.x + 350 + DISCLOSURE_UNIT_HALF_STROKE,
    yMin: copy.y - DISCLOSURE_UNIT_HALF_STROKE,
    yMax: copy.y + 64 + DISCLOSURE_UNIT_HALF_STROKE,
  };
}

/** Returns the policy mark bounding box inside one disclosure field row. */
export function getDisclosurePolicyMarkBox(
  disclosure: "retain" | "share",
  rowX: number,
  rowY: number,
): StockObstacleBox {
  return disclosure === "share"
    ? {
        xMin: rowX + 18,
        xMax: rowX + 26,
        yMin: rowY + 8,
        yMax: rowY + 16,
      }
    : {
        xMin: rowX + 17,
        xMax: rowX + 27,
        yMin: rowY + 7,
        yMax: rowY + 17,
      };
}

/** Intersects inner field outline and outer document rounded-rect bounds. */
export function getDisclosureRowInnerRect(
  options: Readonly<RowBoundsOptions>,
): StockTextRectangle {
  const { baseSlot, rowX, rowY, fieldRadius, documentRadius } = options;
  const fieldInset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 340,
    height: 64,
    radius: fieldRadius,
    stroke: DISCLOSURE_UNIT_HALF_STROKE,
    top: rowY,
  });
  const docInset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 360,
    height: 360,
    radius: documentRadius,
    stroke: DISCLOSURE_UNIT_HALF_STROKE,
    top: 156,
  });
  const fieldRect: StockTextRectangle = {
    x: rowX + 10 + DISCLOSURE_UNIT_HALF_STROKE + fieldInset,
    y: rowY + DISCLOSURE_UNIT_HALF_STROKE,
    width: Math.max(0.01, 340 - (DISCLOSURE_UNIT_HALF_STROKE + fieldInset) * 2),
    height: 64 - DISCLOSURE_UNIT_HALF_STROKE * 2,
  };
  const documentRect: StockTextRectangle = {
    x: rowX + DISCLOSURE_UNIT_HALF_STROKE + docInset,
    y: 156 + DISCLOSURE_UNIT_HALF_STROKE,
    width: Math.max(0.01, 360 - (DISCLOSURE_UNIT_HALF_STROKE + docInset) * 2),
    height: 360 - DISCLOSURE_UNIT_HALF_STROKE * 2,
  };
  return getIntersectedStockBounds(fieldRect, documentRect);
}

/** Builds label and optional value slot specs for one original or copy row. */
export function getDisclosureRowFieldSpecs(
  context: Readonly<DisclosureBuildContext>,
  fieldIndex: number,
  rowX: number,
  prefix: "fields" | "copies",
): DisclosureFieldSlotSpec[] {
  const field = context.input.fields[fieldIndex];
  const rowY = 168 + fieldIndex * 68;
  const labelSpec: DisclosureFieldSlotSpec = {
    slotId: `${prefix}.${fieldIndex}.label`,
    fieldPath: ["fields", fieldIndex, "label"],
    text: field.label,
    x: rowX + 34,
    y: rowY + 16,
  };
  if (!context.input.showValues) {
    return [labelSpec];
  }
  return [
    labelSpec,
    {
      slotId: `${prefix}.${fieldIndex}.value`,
      fieldPath: ["fields", fieldIndex, "value"],
      text: field.value,
      x: rowX + 34,
      y: rowY + 46,
    },
  ];
}

/** Returns policy-mark, copy-occlusion, and legend obstacles for originals. */
export function getDisclosureOriginalObstacles(
  context: Readonly<DisclosureBuildContext>,
  fieldIndex: number,
  sourceX: number,
): StockObstacleBox[] {
  const rowY = 168 + fieldIndex * 68;
  const policyBoxes = context.input.showPolicyMarks
    ? [
        getDisclosurePolicyMarkBox(
          context.input.fields[fieldIndex].disclosure,
          sourceX,
          rowY,
        ),
      ]
    : [];
  const copyBoxes = context.timeline.flatMap((pose) => {
    return pose.copies
      .filter((copy) => {
        return copy.mounted;
      })
      .map(_getCopyOuterBox);
  });
  return [...policyBoxes, ...copyBoxes, ...context.captionLineBoxes];
}

/** Returns pose-shifted foreground obstacles for one moving outbound copy. */
export function getDisclosureCopyObstaclesForPose(
  context: Readonly<DisclosureBuildContext>,
  entry: Readonly<DisclosureCopySchedule>,
  pose: Readonly<DisclosureFramePose>,
  settledX: number,
  settledY: number,
): StockObstacleBox[] {
  const ownCopy = pose.copies[entry.shareIndex];
  if (!ownCopy.mounted) {
    return [];
  }
  const deltaX = ownCopy.x - settledX;
  const deltaY = ownCopy.y - settledY;
  const laterCopies = pose.copies
    .filter((candidate) => {
      return candidate.mounted && candidate.shareIndex > entry.shareIndex;
    })
    .map(_getCopyOuterBox);
  return [...laterCopies, ...context.captionLineBoxes].map((box) => {
    return {
      xMin: box.xMin - deltaX,
      xMax: box.xMax - deltaX,
      yMin: box.yMin - deltaY,
      yMax: box.yMax - deltaY,
    };
  });
}

/** Intersects canvas bounds across every mounted pose of one outbound copy. */
export function getDisclosureCopyCanvasContainer(
  baseRect: Readonly<StockTextRectangle>,
  timeline: readonly DisclosureFramePose[],
  shareIndex: number,
  settledX: number,
  settledY: number,
): StockTextRectangle {
  return timeline.reduce<StockTextRectangle>((current, pose) => {
    const ownCopy = pose.copies[shareIndex];
    if (!ownCopy.mounted) {
      return current;
    }
    const deltaX = ownCopy.x - settledX;
    const deltaY = ownCopy.y - settledY;
    return getIntersectedStockBounds(current, {
      x: -deltaX,
      y: -deltaY,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, baseRect);
}
