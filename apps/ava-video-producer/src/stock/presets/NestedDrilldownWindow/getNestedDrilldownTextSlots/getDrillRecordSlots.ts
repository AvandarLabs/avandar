import { propEq } from "@avandar/utils";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  COMPARTMENT_WIDTH,
  createDrillNeighbor,
  getDrillParentGroups,
  getDrillSelectionHalfStroke,
  getDrillSlotDiagnostic,
  getDrillSubgroups,
  NESTED_DRILLDOWN_ITEM,
  RECORD_DETAIL_HEIGHT,
  RECORD_FADED_HEIGHT,
  RECORD_START_HEIGHT,
  RECORD_START_WIDTH,
  WINDOW_HEIGHT,
  WINDOW_WIDTH,
  WINDOW_X,
  WINDOW_Y,
} from "../NestedDrilldownTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../NestedDrilldownWindow.schema";

type RecordPose = {
  record: Input["records"][number];
  index: number;
  isParent: boolean;
  isDetail: boolean;
  hasFollowingSubgroupSibling: boolean;
  startX: number;
  startY: number;
  middleX: number;
  middleY: number;
  finalX: number;
  finalY: number;
  endHeight: number;
  parentBoxX: number;
};

type RecordIndices = {
  parentGroupIndex: number;
  siblingIndex: number;
  subgroupIndex: number;
  subgroupRecIndex: number;
  subgroupCount: number;
  detailIndex: number;
};

function _intersectBounds(
  first: Readonly<StockTextRectangle>,
  second: Readonly<StockTextRectangle>,
): StockTextRectangle {
  const left = Math.max(first.x, second.x);
  const top = Math.max(first.y, second.y);
  const right = Math.min(first.x + first.width, second.x + second.width);
  const bottom = Math.min(first.y + first.height, second.y + second.height);
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _getRecordIndices(
  input: Readonly<Input>,
  record: Input["records"][number],
): RecordIndices {
  const siblings = input.records.filter((item) => {
    return item.groups[0] === record.groups[0];
  });
  const parents = input.records.filter((item) => {
    return item.groups[0] === input.selectionPath[0];
  });
  const details = parents.filter((item) => {
    return input.selectionPath.every((value, pathIndex) => {
      return item.groups[pathIndex] === value;
    });
  });
  const subgroupRecords = parents.filter((item) => {
    return item.groups[1] === record.groups[1];
  });
  return {
    parentGroupIndex: getDrillParentGroups(input).indexOf(record.groups[0]),
    siblingIndex: siblings.findIndex(propEq("id", record.id)),
    subgroupIndex: getDrillSubgroups(input).indexOf(record.groups[1]),
    subgroupRecIndex: subgroupRecords.findIndex(propEq("id", record.id)),
    subgroupCount: subgroupRecords.length,
    detailIndex: details.findIndex(propEq("id", record.id)),
  };
}

function _getRecordPose(
  input: Readonly<Input>,
  record: Input["records"][number],
  index: number,
): RecordPose {
  const idx = _getRecordIndices(input, record);
  const isParent = record.groups[0] === input.selectionPath[0];
  const isDetail = idx.detailIndex >= 0;
  const hasTwoLevels = input.selectionPath.length === 2;
  const startX = 48 + idx.parentGroupIndex * 292;
  const shrinksWhileVisible = !isDetail && (isParent || !hasTwoLevels);
  return {
    record,
    index,
    isParent,
    isDetail,
    hasFollowingSubgroupSibling:
      hasTwoLevels &&
      isParent &&
      idx.subgroupRecIndex >= 0 &&
      idx.subgroupRecIndex + 1 < idx.subgroupCount,
    startX,
    startY: 214 + idx.siblingIndex * 42,
    middleX: hasTwoLevels ? 48 + idx.subgroupIndex * 292 : startX,
    middleY: 324 + idx.subgroupRecIndex * 28,
    finalX: isDetail ? 44 + (idx.detailIndex % 2) * 456 : startX,
    finalY: isDetail ? 306 + Math.floor(idx.detailIndex / 2) * 58 : 210,
    endHeight: isDetail
      ? RECORD_DETAIL_HEIGHT
      : shrinksWhileVisible
        ? RECORD_FADED_HEIGHT
        : RECORD_START_HEIGHT,
    parentBoxX: 44 + idx.parentGroupIndex * 292,
  };
}

function _getSlipCornerInset(
  base: WrappedTextSlot,
  pose: Readonly<RecordPose>,
  theme: ResolvedVideoTheme,
): number {
  const radius = theme.semantic.corner.chip * theme.semantic.corner.scale;
  const startInset = getRoundedRectInsetFromTextSlot({
    slot: base,
    width: RECORD_START_WIDTH,
    height: RECORD_START_HEIGHT,
    radius,
    stroke: BOX_HALF_STROKE,
    top: pose.finalY,
  });
  const endInset = getRoundedRectInsetFromTextSlot({
    slot: base,
    width: RECORD_START_WIDTH,
    height: pose.endHeight,
    radius,
    stroke: BOX_HALF_STROKE,
    top: pose.finalY,
  });
  return Math.max(startInset, endInset);
}

function _getSlipInnerBounds(
  base: WrappedTextSlot,
  pose: Readonly<RecordPose>,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const inset = _getSlipCornerInset(base, pose, theme);
  const tightHeight = Math.min(RECORD_START_HEIGHT, pose.endHeight);
  const stackBottom = pose.hasFollowingSubgroupSibling
    ? pose.finalY + 28 - BOX_HALF_STROKE
    : pose.finalY + tightHeight - BOX_HALF_STROKE;
  const frameHalf = getDrillSelectionHalfStroke(input, theme);
  const startLeftClear = pose.isParent
    ? pose.parentBoxX + frameHalf - pose.startX
    : 0;
  const startRightClear = pose.isParent
    ? pose.startX +
      RECORD_START_WIDTH -
      (pose.parentBoxX + COMPARTMENT_WIDTH - frameHalf)
    : 0;
  const detailLeftClear = pose.isDetail
    ? Math.max(0, WINDOW_X + frameHalf - pose.finalX)
    : 0;
  const left =
    pose.finalX +
    Math.max(BOX_HALF_STROKE + inset, startLeftClear, detailLeftClear);
  const right =
    pose.finalX +
    RECORD_START_WIDTH -
    Math.max(BOX_HALF_STROKE + inset, startRightClear);
  const top = pose.finalY + BOX_HALF_STROKE;
  const bottom = Math.min(
    pose.finalY + tightHeight - BOX_HALF_STROKE,
    stackBottom,
  );
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _getSlipShiftExtrema(pose: Readonly<RecordPose>): {
  minDx: number;
  maxDx: number;
  minDy: number;
  maxDy: number;
} {
  const midDx = pose.isParent ? pose.middleX - pose.finalX : 0;
  const midDy = pose.isParent ? pose.middleY - pose.finalY : 0;
  return {
    minDx: Math.min(0, pose.startX - pose.finalX, midDx),
    maxDx: Math.max(0, pose.startX - pose.finalX, midDx),
    minDy: Math.min(0, pose.startY - pose.finalY, midDy),
    maxDy: Math.max(0, pose.startY - pose.finalY, midDy),
  };
}

function _getSlipCanvasAndWindowBounds(
  pose: Readonly<RecordPose>,
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const { minDx, maxDx, minDy, maxDy } = _getSlipShiftExtrema(pose);
  const frameHalf = getDrillSelectionHalfStroke(input, theme);
  const hasMidWindow = input.selectionPath.length === 2 && pose.isParent;
  const midDx = pose.middleX - pose.finalX;
  const midDy = pose.middleY - pose.finalY;
  const { x: cx, y: cy, width: cw, height: ch } = STOCK_TEXT_CANVAS;
  const left = Math.max(
    cx,
    -minDx,
    hasMidWindow ? WINDOW_X + frameHalf - midDx : cx,
  );
  const top = Math.max(
    cy,
    -minDy,
    pose.isDetail ? WINDOW_Y + frameHalf : cy,
    hasMidWindow ? WINDOW_Y + frameHalf - midDy : cy,
  );
  const right = Math.min(
    cw,
    cw - maxDx,
    pose.isDetail ? WINDOW_X + WINDOW_WIDTH - frameHalf : cw,
    hasMidWindow ? WINDOW_X + WINDOW_WIDTH - frameHalf - midDx : cw,
  );
  const bottom = Math.min(
    ch,
    ch - maxDy,
    pose.isDetail ? WINDOW_Y + WINDOW_HEIGHT - frameHalf : ch,
    hasMidWindow ? WINDOW_Y + WINDOW_HEIGHT - frameHalf - midDy : ch,
  );
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

/**
 * Declares `records.<i>.label` slots for `getNestedDrilldownTextSlots`.
 */
export function getDrillRecordSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return input.records.map((record, index) => {
    const pose = _getRecordPose(input, record, index);
    const base = getStockLabelSlot(
      theme,
      NESTED_DRILLDOWN_ITEM,
      ["records", index, "label"],
      record.label,
      pose.finalX + 4,
      pose.finalY + 17,
      RECORD_START_WIDTH - 8,
      14,
      2,
    );
    return {
      ...base,
      availableBounds: _intersectBounds(
        _getSlipInnerBounds(base, pose, input, theme),
        _getSlipCanvasAndWindowBounds(pose, input, theme),
      ),
      ...getDrillSlotDiagnostic({
        theme,
        boxNeighbor: createDrillNeighbor(`records.${index}.slip`, "sketch.box"),
        includeReveal: true,
      }),
    };
  });
}
