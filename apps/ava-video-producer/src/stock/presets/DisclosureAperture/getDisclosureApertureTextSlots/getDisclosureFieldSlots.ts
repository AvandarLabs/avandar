import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  DISCLOSURE_APERTURE_ITEM,
  createDisclosureNeighbor,
  getDisclosureSlotDiagnostic,
} from "../DisclosureApertureTextGeometry";
import {
  getDisclosureCopyCanvasContainer,
  getDisclosureCopyObstaclesForPose,
  getDisclosureOriginalObstacles,
  getDisclosurePolicyMarkBox,
  getDisclosureRowFieldSpecs,
  getDisclosureRowInnerRect,
  type DisclosureFieldSlotSpec,
} from "./getDisclosureFieldSpecs";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { DisclosureBuildContext } from "./getDisclosureCopySlots";

type FinalizeRowSpecOptions = {
  context: Readonly<DisclosureBuildContext>;
  spec: Readonly<DisclosureFieldSlotSpec>;
  rowX: number;
  rowY: number;
  obstacles: readonly StockObstacleBox[];
  diagnostic: ReturnType<typeof getDisclosureSlotDiagnostic>;
  shareIndex?: number;
};

function _buildBaseRowSlot(
  context: Readonly<DisclosureBuildContext>,
  spec: Readonly<DisclosureFieldSlotSpec>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      context.theme,
      DISCLOSURE_APERTURE_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      304,
      12,
      2,
    ),
    slotId: spec.slotId,
  };
}

function _finalizeRowSpec(
  options: Readonly<FinalizeRowSpecOptions>,
): WrappedTextSlot {
  const { context, spec, rowX, rowY, obstacles, diagnostic, shareIndex } =
    options;
  const baseSlot = _buildBaseRowSlot(context, spec);
  const innerRect = getDisclosureRowInnerRect({
    baseSlot,
    rowX,
    rowY,
    fieldRadius: context.metrics.fieldRadius,
    documentRadius: context.metrics.documentRadius,
  });
  const container =
    shareIndex === undefined
      ? innerRect
      : getDisclosureCopyCanvasContainer(
          innerRect,
          context.timeline,
          shareIndex,
          rowX,
          rowY,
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
      obstacles,
    }),
    ...diagnostic,
  };
}

function _buildOriginalFieldSlots(
  context: Readonly<DisclosureBuildContext>,
  diagnostic: ReturnType<typeof getDisclosureSlotDiagnostic>,
): WrappedTextSlot[] {
  const sourceX = context.input.direction === "left-to-right" ? 60 : 540;
  return context.input.fields.flatMap((_field, fieldIndex) => {
    const rowY = 168 + fieldIndex * 68;
    const obstacles = getDisclosureOriginalObstacles(
      context,
      fieldIndex,
      sourceX,
    );
    return getDisclosureRowFieldSpecs(
      context,
      fieldIndex,
      sourceX,
      "fields",
    ).map((spec) => {
      return _finalizeRowSpec({
        context,
        spec,
        rowX: sourceX,
        rowY,
        obstacles,
        diagnostic,
      });
    });
  });
}

function _buildMountedCopySlots(
  context: Readonly<DisclosureBuildContext>,
  diagnostic: ReturnType<typeof getDisclosureSlotDiagnostic>,
): WrappedTextSlot[] {
  const destinationX = context.input.direction === "left-to-right" ? 540 : 60;
  return context.schedule
    .filter((entry) => {
      return entry.isMountedInLoop;
    })
    .flatMap((entry) => {
      const rowY = 168 + entry.fieldIndex * 68;
      const policyBoxes = context.input.showPolicyMarks
        ? [getDisclosurePolicyMarkBox("share", destinationX, rowY)]
        : [];
      const dynamicObstacles = context.timeline.flatMap((pose) => {
        return getDisclosureCopyObstaclesForPose(
          context,
          entry,
          pose,
          destinationX,
          rowY,
        );
      });
      const obstacles = [...policyBoxes, ...dynamicObstacles];
      return getDisclosureRowFieldSpecs(
        context,
        entry.fieldIndex,
        destinationX,
        "copies",
      ).map((spec) => {
        return _finalizeRowSpec({
          context,
          spec,
          rowX: destinationX,
          rowY,
          obstacles,
          diagnostic,
          shareIndex: entry.shareIndex,
        });
      });
    });
}

/** Declares original source field slots and mounted outbound copy slots. */
export function getDisclosureFieldSlots(
  context: Readonly<DisclosureBuildContext>,
): WrappedTextSlot[] {
  const diagnostic = getDisclosureSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: createDisclosureNeighbor("field.outline", "sketch.box"),
    shapeNeighbor: createDisclosureNeighbor("envelope.flap", "sketch.shape"),
    motionNeighbor: createDisclosureNeighbor(
      "copy.crossing",
      "motion.travel.easing",
    ),
  });
  return [
    ..._buildOriginalFieldSlots(context, diagnostic),
    ..._buildMountedCopySlots(context, diagnostic),
  ];
}
