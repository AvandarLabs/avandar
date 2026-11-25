import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createJoinNeighbor,
  getJoinSlotDiagnostic,
  KEYED_ROW_ZIPPER_ITEM,
  ROW_RESULT_HEIGHT,
  ROW_START_Y,
  ROW_STEP_Y,
  TRAY_START_Y,
  type JoinRowPose,
} from "../KeyedRowZipperTextGeometry";
import { getJoinRowBoxAtFrame, getJoinZipEndFrame } from "./getJoinZipMotion";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../KeyedRowZipper.schema";

type HeadingSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  resultCount: number;
  contextPoses: readonly JoinRowPose[];
};

type TopHeadingConfig = {
  field: "title" | "left" | "right" | "key" | "result";
  x: number;
  y: number;
  width: number;
  fontSize: 24 | 18 | 14 | 12;
  maxLines: number;
  anchor?: "middle";
};

const TOP_HEADINGS: readonly TopHeadingConfig[] = [
  { field: "title", x: 44, y: 52, width: 872, fontSize: 24, maxLines: 2 },
  { field: "left", x: 44, y: 110, width: 390, fontSize: 14, maxLines: 2 },
  { field: "right", x: 500, y: 110, width: 390, fontSize: 14, maxLines: 2 },
  {
    field: "key",
    x: 480,
    y: 140,
    width: 410,
    fontSize: 12,
    maxLines: 1,
    anchor: "middle",
  },
  { field: "result", x: 44, y: 125, width: 872, fontSize: 18, maxLines: 1 },
];

function _buildTopHeadingSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  config: Readonly<TopHeadingConfig>,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      KEYED_ROW_ZIPPER_ITEM,
      ["labels", config.field],
      input.labels[config.field],
      config.x,
      config.y,
      config.width,
      config.fontSize,
      config.maxLines,
    ),
    anchor: config.anchor,
  };
  return {
    ...base,
    availableBounds: {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: ROW_START_Y - BOX_HALF_STROKE,
    },
    ...getJoinSlotDiagnostic({
      theme,
      boxNeighbor: createJoinNeighbor("leftRows.0.surface", "sketch.box"),
      includeTravel: true,
    }),
  };
}

function _hasMidMotionContextOverlap(
  base: WrappedTextSlot,
  contextPoses: readonly JoinRowPose[],
  theme: ResolvedVideoTheme,
): boolean {
  const startFrame = theme.semantic.motion.hero <= 0 ? 90 : 91;
  const endFrame = getJoinZipEndFrame(theme);
  const lines = getStockSlotLineBounds(base);
  if (
    contextPoses.length === 0 ||
    endFrame < startFrame ||
    lines.length === 0
  ) {
    return false;
  }
  const frames = Array.from(
    { length: endFrame - startFrame + 1 },
    (_unused, offset) => {
      return startFrame + offset;
    },
  );
  return frames.some((frame) => {
    return contextPoses.some((pose) => {
      const box = getJoinRowBoxAtFrame(pose, frame, theme);
      return lines.some((line) => {
        return (
          line.xMax > box.left &&
          line.xMin < box.right &&
          line.yMax > box.top &&
          line.yMin < box.bottom
        );
      });
    });
  });
}

function _getUnmatchedBounds(
  base: WrappedTextSlot,
  options: Readonly<HeadingSlotsOptions>,
): StockTextRectangle {
  const { resultCount, contextPoses, theme } = options;
  const top =
    resultCount > 0
      ? ROW_START_Y +
        (resultCount - 1) * ROW_STEP_Y +
        ROW_RESULT_HEIGHT +
        BOX_HALF_STROKE
      : STOCK_TEXT_CANVAS.y;
  const bottom =
    contextPoses.length > 0
      ? TRAY_START_Y - BOX_HALF_STROKE
      : STOCK_TEXT_CANVAS.height;
  const occluded = _hasMidMotionContextOverlap(base, contextPoses, theme);
  return {
    x: STOCK_TEXT_CANVAS.x,
    y: top,
    width: STOCK_TEXT_CANVAS.width,
    height: occluded ? 0.01 : Math.max(0.01, bottom - top),
  };
}

function _buildUnmatchedHeadingSlot(
  options: Readonly<HeadingSlotsOptions>,
): WrappedTextSlot[] {
  const { input, theme } = options;
  if (!input.showUnmatchedTray) {
    return [];
  }
  const base = getStockLabelSlot(
    theme,
    KEYED_ROW_ZIPPER_ITEM,
    ["labels", "unmatched"],
    input.labels.unmatched,
    44,
    438,
    872,
    14,
    1,
  );
  return [
    {
      ...base,
      availableBounds: _getUnmatchedBounds(base, options),
      ...getJoinSlotDiagnostic({
        theme,
        boxNeighbor: createJoinNeighbor("tray.rows", "sketch.box"),
        includeTravel: true,
      }),
    },
  ];
}

/**
 * Declares `labels.{title,left,right,key,result,unmatched}` slots for
 * `getKeyedRowZipperTextSlots`.
 */
export function getJoinHeadingSlots(
  options: Readonly<HeadingSlotsOptions>,
): TextSlot[] {
  const topSlots = TOP_HEADINGS.map((config) => {
    return _buildTopHeadingSlot(options.input, options.theme, config);
  });
  return [...topSlots, ..._buildUnmatchedHeadingSlot(options)];
}
