import { propEq } from "@avandar/utils";
import { getEffectiveStockTextStyle } from "../../../graphics-common/getEffectiveStockTextStyle";
import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  CLASSROOM_DAY_PRESENCE_ITEM,
  createClassroomNeighbor,
  getClassroomSlotDiagnostic,
  type ClassroomDeskPosition,
  type ClassroomFramePose,
} from "../ClassroomDayPresenceTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ClassroomDayPresence.schema";
import type { ClassroomObstacle } from "./getClassroomObstaclesForPose";

/** Shared context passed to Classroom Day Presence slot builders. */
export type ClassroomSlotBuildContext = Readonly<{
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  desks: readonly ClassroomDeskPosition[];
  unknownIndices: ReadonlySet<number>;
  poseObstacles: ReadonlyArray<
    Readonly<{
      pose: ClassroomFramePose;
      obstacles: readonly ClassroomObstacle[];
    }>
  >;
}>;

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

function _clearSlotAcrossPoses(
  slot: TextSlot,
  poseObstacles: ClassroomSlotBuildContext["poseObstacles"],
  ignoreCrossFadeLearner?: number,
): StockTextRectangle {
  const bands =
    slot.policy === "single-line"
      ? (() => {
          const paint = getStockTextPaint(slot);
          return paint ? [paint] : [];
        })()
      : getStockSlotLineBounds(slot);
  return poseObstacles.reduce<StockTextRectangle>((current, { obstacles }) => {
    const activeObstacles =
      ignoreCrossFadeLearner === undefined
        ? obstacles
        : obstacles.filter((obstacle) => {
            return obstacle.crossFadeLearnerIndex !== ignoreCrossFadeLearner;
          });
    return getIntersectedStockBounds(
      current,
      getBoundsClearedOfObstacles({
        bands,
        initial: CANVAS_EDGES,
        obstacles: activeObstacles,
      }),
    );
  }, STOCK_TEXT_CANVAS);
}

function _buildLearnerLabelSlot(
  context: ClassroomSlotBuildContext,
  desk: ClassroomDeskPosition,
): WrappedTextSlot {
  const { theme, poseObstacles } = context;
  const baseSlot = getStockLabelSlot(
    theme,
    CLASSROOM_DAY_PRESENCE_ITEM,
    ["learners", desk.index, "label"],
    desk.label,
    desk.x - 65,
    desk.y + 67,
    130,
    12,
    3,
  );
  return {
    ...baseSlot,
    availableBounds: _clearSlotAcrossPoses(baseSlot, poseObstacles),
    ...getClassroomSlotDiagnostic({
      theme,
      boxNeighbor: createClassroomNeighbor(
        `learners.${desk.index}.desk`,
        "sketch.box",
      ),
      shapeNeighbor: createClassroomNeighbor(
        `learners.${desk.index}.legs`,
        "sketch.shape",
      ),
      motionNeighbor: createClassroomNeighbor(
        `learners.${desk.index}.silhouette`,
        "motion.reveal.easing",
      ),
    }),
  };
}

function _buildUnknownSlot(
  context: ClassroomSlotBuildContext,
  desk: ClassroomDeskPosition,
): SingleLineTextSlot[] {
  if (!context.unknownIndices.has(desk.index)) {
    return [];
  }
  const { theme, poseObstacles } = context;
  const effective = getEffectiveStockTextStyle({
    role: theme.semantic.text.graphic.body,
    codeRole: theme.semantic.text.graphic.code,
    fontSizes: theme.mantine.fontSizes,
  });
  const baseSlot: SingleLineTextSlot = {
    item: CLASSROOM_DAY_PRESENCE_ITEM,
    slotId: `learners.${desk.index}.unknown`,
    fieldPath: ["learners", desk.index],
    tokenPath: "text.graphic.body",
    text: "?",
    ...effective,
    policy: "single-line",
    x: desk.x,
    y: desk.y - 8,
    width: STOCK_TEXT_CANVAS.width,
    anchor: "middle",
    classicValidation: { policy: "unbounded" },
    availableBounds: STOCK_TEXT_CANVAS,
  };
  return [
    {
      ...baseSlot,
      availableBounds: _clearSlotAcrossPoses(
        baseSlot,
        poseObstacles,
        desk.index,
      ),
      ...getClassroomSlotDiagnostic({
        theme,
        boxNeighbor: createClassroomNeighbor(
          `learners.${desk.index}.chair`,
          "sketch.box",
        ),
        motionNeighbor: createClassroomNeighbor(
          `learners.${desk.index}.unknownFade`,
          "motion.reveal.easing",
        ),
      }),
    },
  ];
}

function _buildImpressionSlots(
  context: ClassroomSlotBuildContext,
  desk: ClassroomDeskPosition,
): SingleLineTextSlot[] {
  const { input, theme, poseObstacles } = context;
  if (!input.showDayImpressions) {
    return [];
  }
  const effective = getEffectiveStockTextStyle({
    role: theme.semantic.text.graphic.data,
    codeRole: theme.semantic.text.graphic.code,
    fontSizes: theme.mantine.fontSizes,
  });
  return input.days.map((day, dayIndex) => {
    const center = desk.x - 40 + dayIndex * 40;
    const record = day.records.find(propEq("learnerId", desk.id));
    const state = record ? record.state : "absent";
    const baseSlot: SingleLineTextSlot = {
      item: CLASSROOM_DAY_PRESENCE_ITEM,
      slotId: `learners.${desk.index}.impressions.${dayIndex}`,
      fieldPath: ["learners", desk.index, "impressions", dayIndex],
      tokenPath: "text.graphic.data",
      text: String(dayIndex + 1),
      ...effective,
      policy: "single-line",
      x: center - 11,
      y: desk.y + 113,
      width: STOCK_TEXT_CANVAS.width,
      anchor: "start",
      classicValidation: { policy: "unbounded" },
      availableBounds: STOCK_TEXT_CANVAS,
    };
    return {
      ...baseSlot,
      availableBounds: _clearSlotAcrossPoses(baseSlot, poseObstacles),
      ...getClassroomSlotDiagnostic({
        theme,
        boxNeighbor:
          state === "absent"
            ? createClassroomNeighbor(
                `learners.${desk.index}.impressions.${dayIndex}.mark`,
                "sketch.box",
              )
            : undefined,
        shapeNeighbor:
          state === "unknown"
            ? createClassroomNeighbor(
                `learners.${desk.index}.impressions.${dayIndex}.mark`,
                "sketch.shape",
              )
            : undefined,
      }),
    };
  });
}

/** Declares all learner desk, unknown-marker, and day-impression slots. */
export function getClassroomDeskTextSlots(
  context: ClassroomSlotBuildContext,
): TextSlot[] {
  return context.desks.flatMap((desk) => {
    return [
      _buildLearnerLabelSlot(context, desk),
      ..._buildUnknownSlot(context, desk),
      ..._buildImpressionSlots(context, desk),
    ];
  });
}
