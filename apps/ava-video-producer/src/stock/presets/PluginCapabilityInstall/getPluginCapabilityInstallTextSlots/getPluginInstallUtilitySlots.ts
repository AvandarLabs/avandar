import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  PLUGIN_INSTALL_ITEM,
  PLUGIN_UNIT_HALF_STROKE,
  PLUGIN_UTILITY_SEATED_Y,
  PLUGIN_UTILITY_START_Y,
  createPluginInstallNeighbor,
  getPluginInstallSlotDiagnostic,
  type PluginInstallFramePose,
  type PluginInstallThemeMetrics,
} from "../PluginCapabilityInstallTextGeometry";
import { getPluginInstallObstacleBoxes } from "./getPluginInstallObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../PluginCapabilityInstall.schema";

/** Shared theme, timeline, and geometry metrics for slot construction. */
export type PluginInstallBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly PluginInstallFramePose[];
  metrics: Readonly<PluginInstallThemeMetrics>;
};

/** Configuration for one obstacle-cleared plugin-install text slot. */
export type PluginInstallSlotSpec = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  isSlotVisible: (pose: Readonly<PluginInstallFramePose>) => boolean;
  boxNeighborId?: string;
  shapeNeighborId?: string;
  motionNeighborId?: string;
  motionKinds?: ReadonlyArray<"travel" | "reveal">;
};

type UtilityBodyEntry = {
  slotId: string;
  fieldPath: readonly string[];
  text: string;
  yOffset: number;
  fontSize: FitTextSize;
  maxLines: number;
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: 0,
  top: 0,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _createBaseSlot(
  theme: ResolvedVideoTheme,
  spec: Readonly<PluginInstallSlotSpec>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      PLUGIN_INSTALL_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      spec.fontSize,
      spec.maxLines,
    ),
    slotId: spec.slotId,
  };
}

/** Builds one wrapped slot cleared against all coexisting scene obstacles. */
export function createClearedPluginInstallSlot(
  context: Readonly<PluginInstallBuildContext>,
  spec: Readonly<PluginInstallSlotSpec>,
): WrappedTextSlot {
  const baseSlot = _createBaseSlot(context.theme, spec);
  const motionKinds = spec.motionKinds ?? ["travel", "reveal"];
  const motionToken = motionKinds.includes("travel")
    ? "motion.travel.easing"
    : "motion.reveal.easing";
  const obstacles = getPluginInstallObstacleBoxes({
    input: context.input,
    timeline: context.timeline,
    metrics: context.metrics,
    isSlotVisible: spec.isSlotVisible,
    includeRecordCards: true,
    includeCountingStencil: true,
    includeSocketAndUtility: true,
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getPluginInstallSlotDiagnostic({
      theme: context.theme,
      boxNeighbor: spec.boxNeighborId
        ? createPluginInstallNeighbor(spec.boxNeighborId, "sketch.box")
        : undefined,
      shapeNeighbor: spec.shapeNeighborId
        ? createPluginInstallNeighbor(spec.shapeNeighborId, "sketch.shape")
        : undefined,
      motionNeighbor: spec.motionNeighborId
        ? createPluginInstallNeighbor(spec.motionNeighborId, motionToken)
        : undefined,
      motionKinds,
    }),
  };
}

function _getSocketInnerRect(
  baseSlot: WrappedTextSlot,
  socketCornerRadius: number,
): StockTextRectangle {
  const socketInset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 395,
    height: 110,
    radius: socketCornerRadius,
    stroke: PLUGIN_UNIT_HALF_STROKE,
    top: 192,
  });
  return {
    x: 500 + PLUGIN_UNIT_HALF_STROKE + socketInset,
    y: 192 + PLUGIN_UNIT_HALF_STROKE,
    width: Math.max(0.01, 395 - (PLUGIN_UNIT_HALF_STROKE + socketInset) * 2),
    height: 110 - PLUGIN_UNIT_HALF_STROKE * 2,
  };
}

function _getUtilityBoundsAcrossPoses(
  context: Readonly<PluginInstallBuildContext>,
  baseSlot: WrappedTextSlot,
  settledY: number,
): StockTextRectangle {
  const { metrics, timeline } = context;
  const moduleInset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 379,
    height: 100,
    radius: metrics.utilityCornerRadius,
    stroke: PLUGIN_UNIT_HALF_STROKE,
    top: settledY,
  });
  const moduleRect: StockTextRectangle = {
    x: 508 + PLUGIN_UNIT_HALF_STROKE + moduleInset,
    y: settledY + PLUGIN_UNIT_HALF_STROKE,
    width: Math.max(0.01, 379 - (PLUGIN_UNIT_HALF_STROKE + moduleInset) * 2),
    height: 100 - PLUGIN_UNIT_HALF_STROKE * 2,
  };
  return timeline
    .filter((pose) => {
      return pose.utilityVisible;
    })
    .reduce<StockTextRectangle>((current, pose) => {
      const withCanvas = getIntersectedStockBounds(current, {
        x: 0,
        y: settledY - pose.utilityY,
        width: STOCK_TEXT_CANVAS.width,
        height: STOCK_TEXT_CANVAS.height,
      });
      return pose.installation === 1
        ? getIntersectedStockBounds(
            withCanvas,
            _getSocketInnerRect(baseSlot, metrics.socketCornerRadius),
          )
        : withCanvas;
    }, moduleRect);
}

function _buildUtilityBodySlot(
  context: Readonly<PluginInstallBuildContext>,
  entry: Readonly<UtilityBodyEntry>,
  settledY: number,
): WrappedTextSlot {
  const { theme } = context;
  const baseSlot = _createBaseSlot(theme, {
    slotId: entry.slotId,
    fieldPath: entry.fieldPath,
    text: entry.text,
    x: 522,
    y: settledY + entry.yOffset,
    width: 350,
    fontSize: entry.fontSize,
    maxLines: entry.maxLines,
    isSlotVisible: (pose) => {
      return pose.utilityVisible;
    },
  });
  return {
    ...baseSlot,
    availableBounds: _getUtilityBoundsAcrossPoses(context, baseSlot, settledY),
    ...getPluginInstallSlotDiagnostic({
      theme,
      boxNeighbor: createPluginInstallNeighbor("utility.body", "sketch.box"),
      motionNeighbor: createPluginInstallNeighbor(
        "utility.install",
        "motion.travel.easing",
      ),
      motionKinds: ["travel", "reveal"],
    }),
  };
}

/**
 * Declares moving utility-module label and operation slots for
 * `plugin-capability-install` with additive card and enclosing-socket corners.
 */
export function getPluginInstallUtilitySlots(
  context: Readonly<PluginInstallBuildContext>,
): WrappedTextSlot[] {
  const { input } = context;
  const settledY =
    input.installation.choice === "install"
      ? PLUGIN_UTILITY_SEATED_Y
      : PLUGIN_UTILITY_START_Y;
  const entries: readonly UtilityBodyEntry[] = [
    {
      slotId: "utility.label",
      fieldPath: ["utility", "label"],
      text: input.utility.label,
      yOffset: 22,
      fontSize: 14,
      maxLines: 3,
    },
    {
      slotId: "utility.operationLabel",
      fieldPath: ["utility", "operationLabel"],
      text: input.utility.operationLabel,
      yOffset: 76,
      fontSize: 12,
      maxLines: 2,
    },
  ];
  return entries.map((entry) => {
    return _buildUtilityBodySlot(context, entry, settledY);
  });
}
