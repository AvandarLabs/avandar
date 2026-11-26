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
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CLASSROOM_DAY_PRESENCE_ITEM,
  CLASSROOM_TOTAL_KEYS,
  createClassroomNeighbor,
  getClassroomDayTotalTexts,
  getClassroomDeskPositionsFromInput,
  getClassroomSlotDiagnostic,
  getClassroomTimelineFromTheme,
} from "../ClassroomDayPresenceTextGeometry";
import { getClassroomClearanceRelations } from "./getClassroomClearanceRelations";
import {
  getClassroomDeskTextSlots,
  type ClassroomSlotBuildContext,
} from "./getClassroomDeskTextSlots";
import { getClassroomObstaclesForPose } from "./getClassroomObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ClassroomDayPresence.schema";

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

function _clearAcrossPoses(
  slot: TextSlot,
  poseObstacles: ClassroomSlotBuildContext["poseObstacles"],
): StockTextRectangle {
  const bands =
    slot.policy === "single-line"
      ? (() => {
          const paint = getStockTextPaint(slot);
          return paint ? [paint] : [];
        })()
      : getStockSlotLineBounds(slot);
  return poseObstacles.reduce<StockTextRectangle>((current, { obstacles }) => {
    return getIntersectedStockBounds(
      current,
      getBoundsClearedOfObstacles({
        bands,
        initial: CANVAS_EDGES,
        obstacles,
      }),
    );
  }, STOCK_TEXT_CANVAS);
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

function _getDayHeaderSlots(context: ClassroomSlotBuildContext): TextSlot[] {
  const { input, theme, poseObstacles } = context;
  const secondaryStyle = getEffectiveStockTextStyle({
    role: theme.semantic.text.graphic.secondary,
    codeRole: theme.semantic.text.graphic.code,
    fontSizes: theme.mantine.fontSizes,
  });
  return input.days.flatMap((day, index) => {
    const numberSlot: SingleLineTextSlot = {
      item: CLASSROOM_DAY_PRESENCE_ITEM,
      slotId: `days.${index}.number`,
      fieldPath: ["days", index],
      tokenPath: "text.graphic.secondary",
      text: String(index + 1),
      ...secondaryStyle,
      policy: "single-line",
      x: 32 + index * 310,
      y: 32,
      width: STOCK_TEXT_CANVAS.width,
      anchor: "start",
      classicValidation: { policy: "unbounded" },
      availableBounds: STOCK_TEXT_CANVAS,
    };
    const labelSlot = getStockLabelSlot(
      theme,
      CLASSROOM_DAY_PRESENCE_ITEM,
      ["days", index, "label"],
      day.label,
      56 + index * 310,
      32,
      270,
      16,
      3,
    );
    const ruleDiagnostic = getClassroomSlotDiagnostic({
      theme,
      shapeNeighbor: createClassroomNeighbor(
        `days.${index}.rule`,
        "sketch.shape",
      ),
    });
    return [
      {
        ...numberSlot,
        availableBounds: _clearAcrossPoses(numberSlot, poseObstacles),
        ...ruleDiagnostic,
      },
      {
        ...labelSlot,
        availableBounds: _clearAcrossPoses(labelSlot, poseObstacles),
        ...ruleDiagnostic,
      },
    ];
  });
}

function _getCaptionSlot(context: ClassroomSlotBuildContext): WrappedTextSlot {
  const { input, theme, poseObstacles } = context;
  const baseSlot = getStockLabelSlot(
    theme,
    CLASSROOM_DAY_PRESENCE_ITEM,
    ["caption"],
    input.caption,
    32,
    124,
    896,
    12,
    1,
  );
  return {
    ...baseSlot,
    availableBounds: _clearAcrossPoses(baseSlot, poseObstacles),
    ...getClassroomSlotDiagnostic({
      theme,
      boxNeighbor: createClassroomNeighbor("desks.chair", "sketch.box"),
      shapeNeighbor: createClassroomNeighbor("days.rule", "sketch.shape"),
      motionNeighbor: createClassroomNeighbor(
        "desks.silhouette",
        "motion.reveal.easing",
      ),
    }),
  };
}

function _buildTotalSlotPair(
  context: ClassroomSlotBuildContext,
  key: (typeof CLASSROOM_TOTAL_KEYS)[number],
  index: number,
): WrappedTextSlot[] {
  const { input, theme, poseObstacles } = context;
  const labelBase = getStockLabelSlot(
    theme,
    CLASSROOM_DAY_PRESENCE_ITEM,
    ["labels", key],
    input.labels[key],
    54 + index * 232,
    542,
    194,
    12,
    3,
  );
  const dayTexts = getClassroomDayTotalTexts(input, key);
  const totalBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CLASSROOM_DAY_PRESENCE_ITEM,
      ["totals", key],
      dayTexts[0],
      54 + index * 232,
      592,
      194,
      14,
      1,
    ),
    ...(dayTexts.length > 1 ? { envelopeTexts: dayTexts } : {}),
  };
  const boxNeighbor = createClassroomNeighbor(
    "totals.absentSymbol",
    "sketch.box",
  );
  const shapeNeighbor = createClassroomNeighbor(
    "totals.unknownSymbol",
    "sketch.shape",
  );
  return [
    {
      ...labelBase,
      availableBounds: _clearAcrossPoses(labelBase, poseObstacles),
      ...getClassroomSlotDiagnostic({
        theme,
        boxNeighbor:
          key === "present" || key === "absent" ? boxNeighbor : undefined,
        shapeNeighbor:
          key === "absent" || key === "unknown" ? shapeNeighbor : undefined,
      }),
    },
    {
      ...totalBase,
      availableBounds: _clearAcrossPoses(totalBase, poseObstacles),
      ...getClassroomSlotDiagnostic({
        theme,
        boxNeighbor: key === "absent" ? boxNeighbor : undefined,
        shapeNeighbor: key === "unknown" ? shapeNeighbor : undefined,
      }),
    },
  ];
}

function _getTotalSlots(context: ClassroomSlotBuildContext): WrappedTextSlot[] {
  return CLASSROOM_TOTAL_KEYS.flatMap((key, index) => {
    return _buildTotalSlotPair(context, key, index);
  });
}

/**
 * Declares every mounted day, caption, desk, impression, and total slot for
 * `classroom-day-presence` with 2D obstacle and text-to-text clearance.
 */
export function getClassroomDayPresenceTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const desks = getClassroomDeskPositionsFromInput(input);
  const timeline = getClassroomTimelineFromTheme(input, theme);
  const unknownIndices = new Set(
    desks
      .filter((desk) => {
        return timeline.some((pose) => {
          return pose.unknownByLearner[desk.index] > 0;
        });
      })
      .map((desk) => {
        return desk.index;
      }),
  );
  const poseObstacles = timeline.map((pose) => {
    return {
      pose,
      obstacles: getClassroomObstaclesForPose({ input, theme, desks, pose }),
    };
  });
  const context: ClassroomSlotBuildContext = {
    input,
    theme,
    desks,
    unknownIndices,
    poseObstacles,
  };
  const slots = [
    ..._getDayHeaderSlots(context),
    _getCaptionSlot(context),
    ...getClassroomDeskTextSlots(context),
    ..._getTotalSlots(context),
  ];
  return withStockTextClearance(
    slots,
    getClassroomClearanceRelations({ input, desks, unknownIndices }),
  ).map(_clampClearedSlot);
}
