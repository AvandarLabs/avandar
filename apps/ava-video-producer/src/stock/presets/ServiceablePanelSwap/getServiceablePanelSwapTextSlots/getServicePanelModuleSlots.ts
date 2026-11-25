import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SERVICE_PANEL_ITEM,
  createServicePanelNeighbor,
  getServicePanelSlotDiagnostic,
  type ServicePanelFramePose,
  type ServicePanelThemeMetrics,
} from "../ServiceablePanelSwapTextGeometry";
import { getServiceModuleForegroundObstacles } from "./getServicePanelObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ServiceablePanelSwap.schema";

/** Shared theme, timeline, and geometry metrics for panel swap slots. */
export type ServicePanelBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly ServicePanelFramePose[];
  metrics: Readonly<ServicePanelThemeMetrics>;
};

type ModulePoseSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  baseCardX: number;
  baseCardY: number;
  moduleIndex: number | "replacement";
  getPoseOrigin: (pose: Readonly<ServicePanelFramePose>) => {
    cardX: number;
    cardY: number;
  };
};

function _getCardInnerRect(
  baseSlot: WrappedTextSlot,
  cardX: number,
  cardY: number,
  metrics: Readonly<ServicePanelThemeMetrics>,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 136,
    height: 128,
    radius: metrics.moduleCornerRadius,
    stroke: metrics.defaultHalf,
    top: cardY,
  });
  return {
    x: cardX + metrics.defaultHalf + inset,
    y: cardY + metrics.defaultHalf,
    width: Math.max(0.01, 136 - (metrics.defaultHalf + inset) * 2),
    height: Math.max(0.01, 128 - metrics.defaultHalf * 2),
  };
}

type PoseContainerOptions = {
  baseSlot: WrappedTextSlot;
  enclosureWidth: number;
  deltaX: number;
  deltaY: number;
  cardX: number;
  cardY: number;
  metrics: Readonly<ServicePanelThemeMetrics>;
};

function _getEnclosureInnerRect(
  options: Readonly<PoseContainerOptions>,
): StockTextRectangle {
  const { baseSlot, enclosureWidth, deltaX, deltaY, metrics } = options;
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: enclosureWidth,
    height: 174,
    radius: metrics.enclosureCornerRadius,
    stroke: metrics.emphasisHalf,
    top: 205 - deltaY,
  });
  return {
    x: 160 - deltaX + metrics.emphasisHalf + inset,
    y: 205 - deltaY + metrics.emphasisHalf,
    width: Math.max(0.01, enclosureWidth - (metrics.emphasisHalf + inset) * 2),
    height: Math.max(0.01, 174 - metrics.emphasisHalf * 2),
  };
}

function _getPoseContainerBounds(
  current: Readonly<StockTextRectangle>,
  options: Readonly<PoseContainerOptions>,
): StockTextRectangle {
  const { enclosureWidth, deltaX, deltaY, cardX, cardY } = options;
  const withCanvas = getIntersectedStockBounds(current, {
    x: -deltaX,
    y: -deltaY,
    width: STOCK_TEXT_CANVAS.width,
    height: STOCK_TEXT_CANVAS.height,
  });
  const isSeatedInEnclosure =
    cardX >= 160 &&
    cardX + 136 <= 160 + enclosureWidth &&
    cardY >= 205 &&
    cardY + 128 <= 379;
  return isSeatedInEnclosure
    ? getIntersectedStockBounds(withCanvas, _getEnclosureInnerRect(options))
    : withCanvas;
}

function _getShiftedForegroundObstacles(
  context: Readonly<ServicePanelBuildContext>,
  spec: Readonly<ModulePoseSpec>,
): Array<{ xMin: number; xMax: number; yMin: number; yMax: number }> {
  const { input, timeline, metrics } = context;
  return timeline.flatMap((pose) => {
    const { cardX, cardY } = spec.getPoseOrigin(pose);
    const deltaX = cardX - spec.baseCardX;
    const deltaY = cardY - spec.baseCardY;
    return getServiceModuleForegroundObstacles({
      input,
      pose,
      metrics,
      moduleIndex: spec.moduleIndex,
    }).map((box) => {
      return {
        xMin: box.xMin - deltaX,
        xMax: box.xMax - deltaX,
        yMin: box.yMin - deltaY,
        yMax: box.yMax - deltaY,
      };
    });
  });
}

function _getModuleBoundsAcrossPoses(
  context: Readonly<ServicePanelBuildContext>,
  baseSlot: WrappedTextSlot,
  spec: Readonly<ModulePoseSpec>,
): StockTextRectangle {
  const { input, timeline, metrics } = context;
  const enclosureWidth = input.modules.length * 170 - 10;
  const innerRect = _getCardInnerRect(
    baseSlot,
    spec.baseCardX,
    spec.baseCardY,
    metrics,
  );
  const containerClamped = timeline.reduce<StockTextRectangle>(
    (current, pose) => {
      const { cardX, cardY } = spec.getPoseOrigin(pose);
      return _getPoseContainerBounds(current, {
        baseSlot,
        enclosureWidth,
        deltaX: cardX - spec.baseCardX,
        deltaY: cardY - spec.baseCardY,
        cardX,
        cardY,
        metrics,
      });
    },
    innerRect,
  );
  return getBoundsClearedOfObstacles({
    bands: getStockSlotLineBounds(baseSlot),
    initial: {
      left: containerClamped.x,
      top: containerClamped.y,
      right: containerClamped.x + containerClamped.width,
      bottom: containerClamped.y + containerClamped.height,
    },
    obstacles: _getShiftedForegroundObstacles(context, spec),
  });
}

function _buildModuleSlot(
  context: Readonly<ServicePanelBuildContext>,
  spec: Readonly<ModulePoseSpec>,
): WrappedTextSlot {
  const { theme } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SERVICE_PANEL_ITEM,
      spec.fieldPath,
      spec.text,
      spec.baseCardX + 10,
      spec.baseCardY + 24,
      116,
      14,
      5,
    ),
    slotId: spec.slotId,
  };
  return {
    ...baseSlot,
    availableBounds: _getModuleBoundsAcrossPoses(context, baseSlot, spec),
    ...getServicePanelSlotDiagnostic({
      theme,
      boxNeighbor: createServicePanelNeighbor(
        `${spec.slotId}.card`,
        "sketch.box",
      ),
      shapeNeighbor: createServicePanelNeighbor("worker.arm", "sketch.shape"),
      motionNeighbor: createServicePanelNeighbor(
        "swap.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

/** Declares all original module and replacement module text slots. */
export function getServicePanelModuleSlots(
  context: Readonly<ServicePanelBuildContext>,
): WrappedTextSlot[] {
  const { input, timeline } = context;
  const targetIndex = timeline[0].targetIndex;
  const slotX = timeline[0].slotX;
  const originalSpecs: ModulePoseSpec[] = input.modules.map((module, index) => {
    const fixedX = 180 + index * 170;
    return {
      slotId: `modules.${index}.label`,
      fieldPath: ["modules", index, "label"],
      text: module.label,
      baseCardX: fixedX,
      baseCardY: 235,
      moduleIndex: index,
      getPoseOrigin: (pose) => {
        return index === targetIndex
          ? { cardX: pose.originalX, cardY: pose.originalY }
          : { cardX: fixedX, cardY: 235 };
      },
    };
  });
  const replacementSpec: ModulePoseSpec = {
    slotId: "replacement.label",
    fieldPath: ["replacement", "label"],
    text: input.replacement.label,
    baseCardX: slotX,
    baseCardY: 235,
    moduleIndex: "replacement",
    getPoseOrigin: (pose) => {
      return { cardX: pose.replacementX, cardY: pose.replacementY };
    },
  };
  return [...originalSpecs, replacementSpec].map((spec) => {
    return _buildModuleSlot(context, spec);
  });
}
