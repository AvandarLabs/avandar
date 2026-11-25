import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createRefreshNeighbor,
  DIVIDER_X,
  getRefreshSlotDiagnostic,
  getRefreshStrokeHalf,
  HUMAN_BOX_HEIGHT,
  HUMAN_BOX_OFFSET_Y,
  HUMAN_BOX_WIDTH,
  HUMAN_BOX_X,
  ROW_CORNER,
  ROW_HEIGHT,
  ROW_WIDTH,
  ROW_X,
  SOURCE_REFRESH_ITEM,
} from "../SourceRefreshTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../StatePreservingSourceRefresh.schema";

function _getHumanPinBounds(
  slot: WrappedTextSlot,
  rowY: number,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const boxTop = rowY + HUMAN_BOX_OFFSET_Y;
  const chipInset = getRoundedRectInsetFromTextSlot({
    slot,
    width: HUMAN_BOX_WIDTH,
    height: HUMAN_BOX_HEIGHT,
    radius: theme.semantic.corner.chip * theme.semantic.corner.scale,
    stroke: BOX_HALF_STROKE,
    top: boxTop,
  });
  const outerInset = getRoundedRectInsetFromTextSlot({
    slot,
    width: ROW_WIDTH,
    height: ROW_HEIGHT,
    radius: ROW_CORNER * theme.semantic.corner.scale,
    stroke: BOX_HALF_STROKE,
    top: rowY,
  });
  const left = Math.max(
    HUMAN_BOX_X + BOX_HALF_STROKE + chipInset,
    ROW_X + BOX_HALF_STROKE + outerInset,
    DIVIDER_X + getRefreshStrokeHalf(theme),
  );
  const right = Math.min(
    HUMAN_BOX_X + HUMAN_BOX_WIDTH - BOX_HALF_STROKE - chipInset,
    ROW_X + ROW_WIDTH - BOX_HALF_STROKE - outerInset,
  );
  return {
    x: left,
    y: boxTop + BOX_HALF_STROKE,
    width: Math.max(0.01, right - left),
    height: HUMAN_BOX_HEIGHT - BOX_HALF_STROKE * 2,
  };
}

/**
 * Declares `records.<index>.status` and `records.<index>.assignee` inside the
 * human-pinned region for `getSourceRefreshRecordSlots`.
 */
export function getSourceRefreshHumanSlots(
  record: Input["records"][number],
  index: number,
  rowY: number,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const diagnostic = getRefreshSlotDiagnostic({
    theme,
    boxNeighbor: createRefreshNeighbor(
      `records.${index}.humanPin`,
      "sketch.box",
    ),
    shapeNeighbor: createRefreshNeighbor(
      `records.${index}.divider`,
      "sketch.shape",
    ),
    includeReveal: true,
  });
  return (
    [
      ["status", record.status, 625],
      ["assignee", record.assignee, 765],
    ] as const
  ).map(([field, text, x]) => {
    const base = getStockLabelSlot(
      theme,
      SOURCE_REFRESH_ITEM,
      ["records", index, field],
      text,
      x,
      rowY + 19,
      125,
      12,
      5,
    );
    return {
      ...base,
      availableBounds: _getHumanPinBounds(base, rowY, theme),
      ...diagnostic,
    };
  });
}
