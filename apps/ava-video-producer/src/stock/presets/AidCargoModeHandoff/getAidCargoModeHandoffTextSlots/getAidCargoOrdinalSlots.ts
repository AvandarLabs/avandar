import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  AID_CARGO_ITEM,
  createAidCargoNeighbor,
  getAidCargoSlotDiagnostic,
  type AidCargoFramePose,
  type AidCargoThemeMetrics,
} from "../AidCargoModeHandoffTextGeometry";
import {
  getAidForegroundParcelObstaclesForPose,
  getAidParcelSymbolObstacle,
} from "./aidCargoShapeHelpers";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../AidCargoModeHandoff.schema";

/** Shared theme, timeline, and scaled stroke metrics for Aid Cargo builders. */
export type AidCargoBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly AidCargoFramePose[];
  metrics: Readonly<AidCargoThemeMetrics>;
};

function _toNativeRole(role: Readonly<ResolvedTypeStyle>): ResolvedTypeStyle {
  return {
    ...role,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

function _intersectCanvasPoses(
  initial: Readonly<StockTextRectangle>,
  timeline: readonly AidCargoFramePose[],
  parcelIndex: number,
): StockTextRectangle {
  return timeline.reduce<StockTextRectangle>((current, pose) => {
    const position = pose.parcels[parcelIndex];
    return getIntersectedStockBounds(current, {
      x: STOCK_TEXT_CANVAS.x - position.x,
      y: STOCK_TEXT_CANVAS.y - position.y,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, initial);
}

function _createBaseOrdinalSlot(
  theme: ResolvedVideoTheme,
  parcelIndex: number,
): SingleLineTextSlot {
  const role = _toNativeRole(theme.semantic.text.graphic.value);
  return {
    item: AID_CARGO_ITEM,
    slotId: `parcels.${parcelIndex}.ordinal`,
    fieldPath: ["parcels", parcelIndex],
    tokenPath: "text.graphic.value",
    text: String(parcelIndex + 1),
    role,
    fontSize: role.fontSize,
    x: 6,
    y: 10,
    width: 36,
    anchor: "middle",
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
  };
}

function _getLocalOrdinalBounds(
  context: Readonly<AidCargoBuildContext>,
  baseSlot: SingleLineTextSlot,
  parcel: Input["parcels"][number],
  parcelIndex: number,
): StockTextRectangle {
  const { timeline, metrics } = context;
  const strokeHalf = metrics.defaultStrokeHalf;
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 36,
    height: 36,
    radius: metrics.parcelCornerRadius,
    stroke: strokeHalf,
    top: -18,
  });
  const paint = getStockTextPaint(baseSlot);
  const bands = paint
    ? [
        {
          xMin: paint.xMin,
          xMax: paint.xMax,
          yMin: paint.yMin,
          yMax: paint.yMax,
        },
      ]
    : [];
  const obstacles = [
    getAidParcelSymbolObstacle(parcel.symbol),
    ...timeline.flatMap((pose) => {
      return getAidForegroundParcelObstaclesForPose(pose, parcelIndex, metrics);
    }),
  ];
  const initialBounds: StockBoundsEdges = {
    left: -18 + strokeHalf + inset,
    top: -18 + strokeHalf,
    right: 18 - strokeHalf - inset,
    bottom: 18 - strokeHalf,
  };
  return getBoundsClearedOfObstacles({
    bands,
    initial: initialBounds,
    obstacles,
  });
}

function _buildParcelOrdinalSlot(
  context: Readonly<AidCargoBuildContext>,
  parcel: Input["parcels"][number],
  parcelIndex: number,
): SingleLineTextSlot {
  const { theme, timeline } = context;
  const baseSlot = _createBaseOrdinalSlot(theme, parcelIndex);
  const clearedLocal = _getLocalOrdinalBounds(
    context,
    baseSlot,
    parcel,
    parcelIndex,
  );
  return {
    ...baseSlot,
    availableBounds: _intersectCanvasPoses(clearedLocal, timeline, parcelIndex),
    ...getAidCargoSlotDiagnostic({
      theme,
      boxNeighbor: createAidCargoNeighbor("parcels.body", "sketch.box"),
      shapeNeighbor: createAidCargoNeighbor("parcels.symbol", "sketch.shape"),
      motionNeighbor: createAidCargoNeighbor(
        "parcels.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

/**
 * Declares moving parcel-ordinal slots in local parcel coordinates, checking
 * rounded box inset, symbol clearance, canvas travel, and foreground occlusion.
 */
export function getAidCargoOrdinalSlots(
  context: Readonly<AidCargoBuildContext>,
): SingleLineTextSlot[] {
  return context.input.parcels.map((parcel, parcelIndex) => {
    return _buildParcelOrdinalSlot(context, parcel, parcelIndex);
  });
}
