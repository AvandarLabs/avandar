import { getEffectiveStockTextStyle } from "../../../graphics-common/getEffectiveStockTextStyle";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  CLASSROOM_DAY_PRESENCE_ITEM,
  type ClassroomDeskPosition,
  type ClassroomFramePose,
} from "../ClassroomDayPresenceTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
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

function _createLearnerLabelSlot(
  theme: ResolvedVideoTheme,
  desk: ClassroomDeskPosition,
): WrappedTextSlot {
  return getStockLabelSlot(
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
}

function _createUnknownSlot(
  context: ClassroomSlotBuildContext,
  desk: ClassroomDeskPosition,
): SingleLineTextSlot[] {
  if (!context.unknownIndices.has(desk.index)) {
    return [];
  }
  const { theme } = context;
  const effective = getEffectiveStockTextStyle({
    role: theme.semantic.text.graphic.body,
    codeRole: theme.semantic.text.graphic.code,
    fontSizes: theme.mantine.fontSizes,
  });
  return [
    {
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
    },
  ];
}

function _createImpressionSlots(
  context: ClassroomSlotBuildContext,
  desk: ClassroomDeskPosition,
): SingleLineTextSlot[] {
  const { input, theme } = context;
  if (!input.showDayImpressions) {
    return [];
  }
  const effective = getEffectiveStockTextStyle({
    role: theme.semantic.text.graphic.data,
    codeRole: theme.semantic.text.graphic.code,
    fontSizes: theme.mantine.fontSizes,
  });
  return input.days.map((_day, dayIndex) => {
    const center = desk.x - 40 + dayIndex * 40;
    return {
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
  });
}

/** Declares all learner desk, unknown-marker, and day-impression base slots. */
export function getClassroomDeskTextSlots(
  context: ClassroomSlotBuildContext,
): TextSlot[] {
  return context.desks.flatMap((desk) => {
    return [
      _createLearnerLabelSlot(context.theme, desk),
      ..._createUnknownSlot(context, desk),
      ..._createImpressionSlots(context, desk),
    ];
  });
}
