import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SERVICE_PANEL_ITEM,
  createServicePanelNeighbor,
  getServicePanelSlotDiagnostic,
} from "../ServiceablePanelSwapTextGeometry";
import { getServiceCaptionObstaclesForPose } from "./getServicePanelObstacleBoxes";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { ServicePanelBuildContext } from "./getServicePanelModuleSlots";

type CaptionSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  minFrame: number;
};

function _getTopAndFooterSpecs(
  context: Readonly<ServicePanelBuildContext>,
): CaptionSpec[] {
  const { input } = context;
  return [
    {
      fieldPath: ["labels", "whole"],
      text: input.labels.whole,
      x: 48,
      y: 58,
      width: 276,
      fontSize: 18,
      maxLines: 4,
      minFrame: 0,
    },
    {
      fieldPath: ["labels", "retained"],
      text: input.labels.retained,
      x: 640,
      y: 58,
      width: 276,
      fontSize: 18,
      maxLines: 4,
      minFrame: 0,
    },
    {
      fieldPath: ["labels", "example"],
      text: input.labels.example,
      x: 48,
      y: 582,
      width: 864,
      fontSize: 14,
      maxLines: 1,
      minFrame: 0,
    },
  ];
}

function _getWorkerAndPostSwapSpecs(
  context: Readonly<ServicePanelBuildContext>,
): CaptionSpec[] {
  const { input } = context;
  return [
    {
      fieldPath: ["workerLabel"],
      text: input.workerLabel,
      x: 48,
      y: 150,
      width: 220,
      fontSize: 16,
      maxLines: 3,
      minFrame: 0,
    },
    {
      fieldPath: ["labels", "changed"],
      text: input.labels.changed,
      x: 345,
      y: 58,
      width: 270,
      fontSize: 18,
      maxLines: 4,
      minFrame: 117,
    },
    {
      fieldPath: ["labels", "removed"],
      text: input.labels.removed,
      x: 230,
      y: 450,
      width: 640,
      fontSize: 14,
      maxLines: 3,
      minFrame: 117,
    },
  ];
}

function _getCaptionBounds(
  context: Readonly<ServicePanelBuildContext>,
  baseSlot: WrappedTextSlot,
  minFrame: number,
): WrappedTextSlot["availableBounds"] {
  const { input, timeline, metrics } = context;
  const obstacles = timeline
    .filter((pose) => {
      return pose.frame >= minFrame;
    })
    .flatMap((pose) => {
      return getServiceCaptionObstaclesForPose(input, pose, metrics);
    });
  return getBoundsClearedOfObstacles({
    bands: getStockSlotLineBounds(baseSlot),
    initial: {
      left: STOCK_TEXT_CANVAS.x,
      top: STOCK_TEXT_CANVAS.y,
      right: STOCK_TEXT_CANVAS.width,
      bottom: STOCK_TEXT_CANVAS.height,
    },
    obstacles,
  });
}

function _buildCaptionSlot(
  context: Readonly<ServicePanelBuildContext>,
  spec: Readonly<CaptionSpec>,
): WrappedTextSlot {
  const { theme } = context;
  const baseSlot = getStockLabelSlot(
    theme,
    SERVICE_PANEL_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.fontSize,
    spec.maxLines,
  );
  return {
    ...baseSlot,
    availableBounds: _getCaptionBounds(context, baseSlot, spec.minFrame),
    ...getServicePanelSlotDiagnostic({
      theme,
      boxNeighbor: createServicePanelNeighbor("enclosure.body", "sketch.box"),
      shapeNeighbor: createServicePanelNeighbor(
        "enclosure.latch",
        "sketch.shape",
      ),
      motionNeighbor: createServicePanelNeighbor(
        "swap.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

/** Declares all caption and worker label slots for `serviceable-panel-swap`. */
export function getServicePanelCaptionSlots(
  context: Readonly<ServicePanelBuildContext>,
): WrappedTextSlot[] {
  return [
    ..._getTopAndFooterSpecs(context),
    ..._getWorkerAndPostSwapSpecs(context),
  ].map((spec) => {
    return _buildCaptionSlot(context, spec);
  });
}
