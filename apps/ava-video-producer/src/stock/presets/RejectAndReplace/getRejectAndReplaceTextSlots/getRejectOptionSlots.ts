import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  REJECT_AND_REPLACE_ITEM,
  REJECT_UNIT_HALF_STROKE,
  createRejectNeighbor,
  getRejectSlotDiagnostic,
  type RejectFramePose,
  type RejectThemeMetrics,
} from "../RejectAndReplaceTextGeometry";
import {
  getRejectMarkerBoxesForPose,
  getRejectOptionPanelBox,
} from "./getRejectObstacleBoxes";
import {
  getRejectOptionSpecs,
  type OptionSlotSpec,
} from "./getRejectOptionSpecs";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../RejectAndReplace.schema";

/** Shared theme, timeline, and metrics for Reject and Replace slot builders. */
export type RejectBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly RejectFramePose[];
  metrics: Readonly<RejectThemeMetrics>;
};

function _getPanelInnerRect(
  baseSlot: WrappedTextSlot,
  settledX: number,
  panelWidth: number,
  panelRadius: number,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: panelWidth,
    height: 304,
    radius: panelRadius,
    stroke: REJECT_UNIT_HALF_STROKE,
    top: 210,
  });
  return {
    x: settledX - panelWidth / 2 + REJECT_UNIT_HALF_STROKE + inset,
    y: 210 + REJECT_UNIT_HALF_STROKE,
    width: Math.max(0.01, panelWidth - (REJECT_UNIT_HALF_STROKE + inset) * 2),
    height: Math.max(0.01, 304 - REJECT_UNIT_HALF_STROKE * 2),
  };
}

function _getCentralSlotInnerRect(
  baseSlot: WrappedTextSlot,
  settledX: number,
  slotRadius: number,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 336,
    height: 320,
    radius: slotRadius,
    stroke: REJECT_UNIT_HALF_STROKE,
    top: 202,
  });
  return {
    x: settledX - 168 + REJECT_UNIT_HALF_STROKE + inset,
    y: 202 + REJECT_UNIT_HALF_STROKE,
    width: Math.max(0.01, 336 - (REJECT_UNIT_HALF_STROKE + inset) * 2),
    height: Math.max(0.01, 320 - REJECT_UNIT_HALF_STROKE * 2),
  };
}

function _intersectPoseBounds(
  current: Readonly<StockTextRectangle>,
  baseSlot: WrappedTextSlot,
  spec: Readonly<OptionSlotSpec>,
  pose: Readonly<RejectFramePose>,
  metrics: Readonly<RejectThemeMetrics>,
): StockTextRectangle {
  const liveX = spec.isReplacement ? pose.replacementX : pose.rejectedX;
  const liveWidth = spec.isReplacement ? 320 : pose.rejectedWidth;
  const withPanel = getIntersectedStockBounds(
    current,
    _getPanelInnerRect(baseSlot, spec.settledX, liveWidth, metrics.panelRadius),
  );
  const withSlot =
    pose.centralSlotVisible && liveX === 480
      ? getIntersectedStockBounds(
          withPanel,
          _getCentralSlotInnerRect(baseSlot, spec.settledX, metrics.slotRadius),
        )
      : withPanel;
  if (spec.isReplacement && liveX + 160 > STOCK_TEXT_CANVAS.width) {
    return withSlot;
  }
  return getIntersectedStockBounds(withSlot, {
    x: -(liveX - spec.settledX),
    y: STOCK_TEXT_CANVAS.y,
    width: STOCK_TEXT_CANVAS.width,
    height: STOCK_TEXT_CANVAS.height,
  });
}

function _getOptionContainerBounds(
  baseSlot: WrappedTextSlot,
  spec: Readonly<OptionSlotSpec>,
  visiblePoses: readonly RejectFramePose[],
  metrics: Readonly<RejectThemeMetrics>,
): StockTextRectangle {
  const initialWidth = spec.isReplacement ? 320 : 296;
  const settledCanvas = getIntersectedStockBounds(
    _getPanelInnerRect(
      baseSlot,
      spec.settledX,
      initialWidth,
      metrics.panelRadius,
    ),
    STOCK_TEXT_CANVAS,
  );
  return visiblePoses.reduce<StockTextRectangle>((current, pose) => {
    return _intersectPoseBounds(current, baseSlot, spec, pose, metrics);
  }, settledCanvas);
}

function _getOptionObstacles(
  context: Readonly<RejectBuildContext>,
  spec: Readonly<OptionSlotSpec>,
  visiblePoses: readonly RejectFramePose[],
): StockObstacleBox[] {
  const { input, metrics } = context;
  return visiblePoses.flatMap((pose) => {
    const markerBoxes = getRejectMarkerBoxesForPose(
      input,
      pose,
      metrics,
      spec.isReplacement,
      spec.settledX,
    );
    if (spec.isReplacement || !pose.replacementVisible) {
      return markerBoxes;
    }
    const deltaX = pose.rejectedX - spec.settledX;
    const replacementBox = getRejectOptionPanelBox(pose.replacementX, 320);
    return [
      ...markerBoxes,
      {
        xMin: replacementBox.xMin - deltaX,
        xMax: replacementBox.xMax - deltaX,
        yMin: replacementBox.yMin,
        yMax: replacementBox.yMax,
      },
    ];
  });
}

function _getOptionSlotDiagnostic(
  theme: ResolvedVideoTheme,
  isReplacement: boolean,
): ReturnType<typeof getRejectSlotDiagnostic> {
  const optionName = isReplacement ? "replacement" : "rejected";
  return getRejectSlotDiagnostic({
    theme,
    boxNeighbor: createRejectNeighbor(`${optionName}.panel`, "sketch.box"),
    shapeNeighbor: createRejectNeighbor(`${optionName}.marker`, "sketch.shape"),
    motionNeighbor: createRejectNeighbor(
      "option.travel",
      "motion.travel.easing",
    ),
  });
}

function _buildOptionSlot(
  context: Readonly<RejectBuildContext>,
  spec: Readonly<OptionSlotSpec>,
): WrappedTextSlot {
  const { theme, timeline, metrics } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      REJECT_AND_REPLACE_ITEM,
      spec.fieldPath,
      spec.text,
      spec.settledX,
      spec.y,
      spec.width,
      spec.fontSize,
      spec.maxLines,
    ),
    slotId: spec.slotId,
    anchor: "middle",
  };
  const visiblePoses = timeline.filter(spec.isVisible);
  const container = _getOptionContainerBounds(
    baseSlot,
    spec,
    visiblePoses,
    metrics,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: container.x,
        top: container.y,
        right: container.x + container.width,
        bottom: container.y + container.height,
      },
      obstacles: _getOptionObstacles(context, spec, visiblePoses),
    }),
    ..._getOptionSlotDiagnostic(theme, spec.isReplacement),
  };
}

/** Declares all six rejected and replacement option text slots. */
export function getRejectOptionSlots(
  context: Readonly<RejectBuildContext>,
): WrappedTextSlot[] {
  return getRejectOptionSpecs(context.input).map((spec) => {
    return _buildOptionSlot(context, spec);
  });
}
