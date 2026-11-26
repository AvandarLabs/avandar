import { propEq } from "@avandar/utils";
import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CHOSEN_SERVICE_ACCESS_ITEM,
  createServiceAccessNeighbor,
  getServiceAccessSlotDiagnostic,
  getServiceAccessTimelineFromTheme,
  getServiceAccessXFromIndex,
  type ServiceAccessFramePose,
} from "../ChosenServiceAccessTextGeometry";
import { getServiceAccessClearanceRelations } from "./getServiceAccessClearanceRelations";
import { getServiceAccessObstaclesForPose } from "./getServiceAccessObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ChosenServiceAccess.schema";

type SlotBuildContext = Readonly<{
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  poseObstacles: ReadonlyArray<
    Readonly<{
      pose: ServiceAccessFramePose;
      obstacles: readonly StockObstacleBox[];
    }>
  >;
}>;

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

function _clearAcrossPoses(
  slot: WrappedTextSlot,
  poseObstacles: SlotBuildContext["poseObstacles"],
  includePose: (pose: ServiceAccessFramePose) => boolean,
): StockTextRectangle {
  const bands = getStockSlotLineBounds(slot);
  return poseObstacles.reduce<StockTextRectangle>(
    (current, { pose, obstacles }) => {
      if (!includePose(pose)) {
        return current;
      }
      return getIntersectedStockBounds(
        current,
        getBoundsClearedOfObstacles({
          bands,
          initial: CANVAS_EDGES,
          obstacles,
        }),
      );
    },
    STOCK_TEXT_CANVAS,
  );
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

function _getServiceSlots(context: SlotBuildContext): WrappedTextSlot[] {
  const { input, theme, poseObstacles } = context;
  const labelWidth = input.services.length === 3 ? 204 : 280;
  return input.services.map((service, index) => {
    const baseSlot: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        CHOSEN_SERVICE_ACCESS_ITEM,
        ["services", index, "label"],
        service.label,
        getServiceAccessXFromIndex(index, input.services.length),
        118,
        labelWidth,
        14,
        3,
      ),
      anchor: "middle",
    };
    return {
      ...baseSlot,
      availableBounds: _clearAcrossPoses(baseSlot, poseObstacles, () => {
        return true;
      }),
      ...getServiceAccessSlotDiagnostic({
        theme,
        boxNeighbor: createServiceAccessNeighbor(
          `services.${index}.frame`,
          "sketch.box",
        ),
        shapeNeighbor: createServiceAccessNeighbor(
          `services.${index}.symbol`,
          "sketch.shape",
        ),
        motionNeighbor: createServiceAccessNeighbor(
          `services.${index}.barrier`,
          "motion.travel.easing",
        ),
      }),
    };
  });
}

function _getChoiceSlot(context: SlotBuildContext): WrappedTextSlot[] {
  const { input, theme, poseObstacles } = context;
  if (!input.showChoiceLabel) {
    return [];
  }
  const chosenIndex = input.services.findIndex(
    propEq("id", input.chosenServiceId),
  );
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CHOSEN_SERVICE_ACCESS_ITEM,
      ["labels", "choice"],
      input.labels.choice,
      getServiceAccessXFromIndex(chosenIndex, input.services.length),
      50,
      260,
      14,
      3,
    ),
    anchor: "middle",
  };
  return [
    {
      ...baseSlot,
      availableBounds: _clearAcrossPoses(baseSlot, poseObstacles, (pose) => {
        return pose.showChoiceLabel;
      }),
      ...getServiceAccessSlotDiagnostic({
        theme,
        boxNeighbor: createServiceAccessNeighbor(
          `services.${chosenIndex}.frame`,
          "sketch.box",
        ),
        shapeNeighbor: createServiceAccessNeighbor(
          `services.${chosenIndex}.symbol`,
          "sketch.shape",
        ),
        motionNeighbor: createServiceAccessNeighbor(
          `services.${chosenIndex}.barrier`,
          "motion.travel.easing",
        ),
      }),
    },
  ];
}

function _getBottomSlots(context: SlotBuildContext): WrappedTextSlot[] {
  const { input, theme, poseObstacles } = context;
  const boxNeighbor =
    input.accessChange === "clear-entrance"
      ? createServiceAccessNeighbor("services.frame", "sketch.box")
      : undefined;
  const diagnostic = getServiceAccessSlotDiagnostic({
    theme,
    boxNeighbor,
    shapeNeighbor: createServiceAccessNeighbor(
      "scene.accessRoute",
      "sketch.shape",
    ),
    motionNeighbor: createServiceAccessNeighbor(
      "participant.travel",
      "motion.travel.easing",
    ),
  });
  const baseSlots: WrappedTextSlot[] = [
    getStockLabelSlot(
      theme,
      CHOSEN_SERVICE_ACCESS_ITEM,
      ["labels", "participant"],
      input.labels.participant,
      50,
      524,
      380,
      14,
      2,
    ),
    getStockLabelSlot(
      theme,
      CHOSEN_SERVICE_ACCESS_ITEM,
      ["labels", "staff"],
      input.labels.staff,
      530,
      524,
      380,
      14,
      2,
    ),
    getStockLabelSlot(
      theme,
      CHOSEN_SERVICE_ACCESS_ITEM,
      ["scenarioCaption"],
      input.scenarioCaption,
      50,
      577,
      860,
      12,
      2,
    ),
  ];
  return baseSlots.map((baseSlot) => {
    return {
      ...baseSlot,
      availableBounds: _clearAcrossPoses(baseSlot, poseObstacles, () => {
        return true;
      }),
      ...diagnostic,
    };
  });
}

/**
 * Declares every mounted service, choice, actor, and caption text slot for
 * `chosen-service-access` with 2D obstacle and text-to-text clearance.
 */
export function getChosenServiceAccessTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getServiceAccessTimelineFromTheme(input, theme);
  const poseObstacles = timeline.map((pose) => {
    return {
      pose,
      obstacles: getServiceAccessObstaclesForPose({ input, theme, pose }),
    };
  });
  const context: SlotBuildContext = { input, theme, poseObstacles };
  const slots = [
    ..._getServiceSlots(context),
    ..._getChoiceSlot(context),
    ..._getBottomSlots(context),
  ];
  return withStockTextClearance(
    slots,
    getServiceAccessClearanceRelations(input),
  ).map(_clampClearedSlot);
}
