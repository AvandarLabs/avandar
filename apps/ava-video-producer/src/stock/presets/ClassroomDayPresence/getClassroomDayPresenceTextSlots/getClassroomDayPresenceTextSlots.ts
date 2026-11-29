import { prop } from "@avandar/utils";
import { getEffectiveStockTextStyle } from "../../../graphics-common/getEffectiveStockTextStyle";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CLASSROOM_DAY_PRESENCE_ITEM,
  CLASSROOM_TOTAL_KEYS,
  getClassroomDayTotalTexts,
  getClassroomDeskPositionsFromInput,
  getClassroomTimelineFromTheme,
} from "../ClassroomDayPresenceTextGeometry";
import { clearClassroomTextSlots } from "./clearClassroomTextSlots";
import { getClassroomClearanceRelations } from "./getClassroomClearanceRelations";
import {
  getClassroomDeskTextSlots,
  type ClassroomSlotBuildContext,
} from "./getClassroomDeskTextSlots";
import { getClassroomObstaclesForPose } from "./getClassroomObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ClassroomDayPresence.schema";

function _createOneDayHeaderPair(
  theme: ResolvedVideoTheme,
  secondaryStyle: ReturnType<typeof getEffectiveStockTextStyle>,
  label: string,
  index: number,
): TextSlot[] {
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
    label,
    56 + index * 310,
    32,
    270,
    16,
    3,
  );
  return [numberSlot, labelSlot];
}

function _createDayHeaderSlots(context: ClassroomSlotBuildContext): TextSlot[] {
  const { input, theme } = context;
  const secondaryStyle = getEffectiveStockTextStyle({
    role: theme.semantic.text.graphic.secondary,
    codeRole: theme.semantic.text.graphic.code,
    fontSizes: theme.mantine.fontSizes,
  });
  return input.days.flatMap((day, index) => {
    return _createOneDayHeaderPair(theme, secondaryStyle, day.label, index);
  });
}

function _createTotalSlotPair(
  context: ClassroomSlotBuildContext,
  key: (typeof CLASSROOM_TOTAL_KEYS)[number],
  index: number,
): WrappedTextSlot[] {
  const { input, theme } = context;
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
  return [
    getStockLabelSlot(
      theme,
      CLASSROOM_DAY_PRESENCE_ITEM,
      ["labels", key],
      input.labels[key],
      54 + index * 232,
      542,
      194,
      12,
      3,
    ),
    totalBase,
  ];
}

function _createClassroomContext(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ClassroomSlotBuildContext {
  const desks = getClassroomDeskPositionsFromInput(input);
  const timeline = getClassroomTimelineFromTheme(input, theme);
  const unknownIndices = new Set(
    desks
      .filter((desk) => {
        return timeline.some((pose) => {
          return pose.unknownByLearner[desk.index] > 0;
        });
      })
      .map(prop("index")),
  );
  const poseObstacles = timeline.map((pose) => {
    return {
      pose,
      obstacles: getClassroomObstaclesForPose({ input, theme, desks, pose }),
    };
  });
  return { input, theme, desks, unknownIndices, poseObstacles };
}

/**
 * Declares every mounted day, caption, desk, impression, and total slot for
 * `classroom-day-presence` with post-clearance 2D obstacle checks and
 * differential attribution.
 */
export function getClassroomDayPresenceTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context = _createClassroomContext(input, theme);
  const captionSlot = getStockLabelSlot(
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
  const baseSlots = [
    ..._createDayHeaderSlots(context),
    captionSlot,
    ...getClassroomDeskTextSlots(context),
    ...CLASSROOM_TOTAL_KEYS.flatMap((key, index) => {
      return _createTotalSlotPair(context, key, index);
    }),
  ];
  const cleared = withStockTextClearance(
    baseSlots,
    getClassroomClearanceRelations({
      input,
      desks: context.desks,
      unknownIndices: context.unknownIndices,
    }),
  );
  return clearClassroomTextSlots(cleared, context);
}
