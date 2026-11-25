import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getLiteralDataTextSlot } from "../../../primitives/LiteralDataText/getLiteralDataTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  BRACKET_TOP_OFFSET,
  createDuplicateNeighbor,
  DUPLICATE_CARD_CORNER,
  DUPLICATE_CARD_HEIGHT,
  DUPLICATE_REVIEW_ITEM,
  FOLD_STACK_STEP_Y,
  getDuplicateCardSettledPose,
  getDuplicateSlotDiagnostic,
  ROLE_TICK_HEIGHT,
  type DuplicateCardSettledPose,
} from "../DuplicateReviewTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../DuplicateReviewStack.schema";

type GroupRecordSlotsOptions = {
  input: Input;
  group: Input["groups"][number];
  groupIndex: number;
  theme: ResolvedVideoTheme;
};

type RecordSlotContext = GroupRecordSlotsOptions & {
  record: Input["groups"][number]["records"][number];
  recordIndex: number;
  pose: DuplicateCardSettledPose;
};

function _getCardTextBounds(
  slot: TextSlot,
  pose: Readonly<DuplicateCardSettledPose>,
  theme: ResolvedVideoTheme,
  minTopY?: number,
): StockTextRectangle {
  const radius = DUPLICATE_CARD_CORNER * theme.semantic.corner.scale;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: pose.width,
    height: pose.height,
    radius,
    stroke: BOX_HALF_STROKE,
    top: pose.y,
  });
  const left = pose.x + BOX_HALF_STROKE + inset;
  const right = pose.x + pose.width - BOX_HALF_STROKE - inset;
  const top = Math.max(
    pose.y + BOX_HALF_STROKE,
    minTopY ?? pose.y + BOX_HALF_STROKE,
  );
  const bottom = pose.y + pose.height - BOX_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildRecordLabelSlot(
  context: Readonly<RecordSlotContext>,
): WrappedTextSlot {
  const { groupIndex, record, recordIndex, pose, theme } = context;
  const base = getStockLabelSlot(
    theme,
    DUPLICATE_REVIEW_ITEM,
    ["groups", groupIndex, "records", recordIndex, "label"],
    record.label,
    pose.x + 4,
    pose.y + 18,
    pose.width - 8,
    14,
    3,
  );
  return {
    ...base,
    availableBounds: _getCardTextBounds(base, pose, theme),
  };
}

function _buildRecordComparisonSlot(
  context: Readonly<RecordSlotContext>,
): SingleLineTextSlot {
  const { groupIndex, record, recordIndex, pose, theme } = context;
  const base = getLiteralDataTextSlot({
    theme,
    item: DUPLICATE_REVIEW_ITEM,
    slotId: `groups.${groupIndex}.records.${recordIndex}.comparisonValue`,
    fieldPath: [
      "groups",
      groupIndex,
      "records",
      recordIndex,
      "comparisonValue",
    ],
    text: record.comparisonValue,
    x: pose.x + 3,
    y: pose.y + 76,
    width: pose.width - 3,
  });
  return {
    ...base,
    availableBounds: _getCardTextBounds(base, pose, theme),
  };
}

function _buildRecordIdSlot(
  context: Readonly<RecordSlotContext>,
): SingleLineTextSlot {
  const { input, group, groupIndex, record, recordIndex, pose, theme } =
    context;
  const isStackedAlternative =
    input.finalView !== "comparison-pair" &&
    group.retainedId !== null &&
    !pose.isRetained;
  const minTopY = isStackedAlternative
    ? pose.y - FOLD_STACK_STEP_Y + DUPLICATE_CARD_HEIGHT + BOX_HALF_STROKE
    : undefined;
  const base = getLiteralDataTextSlot({
    theme,
    item: DUPLICATE_REVIEW_ITEM,
    slotId: `groups.${groupIndex}.records.${recordIndex}.id`,
    fieldPath: ["groups", groupIndex, "records", recordIndex, "id"],
    text: record.id,
    x: pose.x + 12,
    y: pose.y + 100,
    width: pose.width - 12,
  });
  return {
    ...base,
    availableBounds: _getCardTextBounds(base, pose, theme, minTopY),
  };
}

function _getRoleBounds(
  input: Readonly<Input>,
  groupIndex: number,
  pose: Readonly<DuplicateCardSettledPose>,
): StockTextRectangle {
  const top = pose.y + pose.height + ROLE_TICK_HEIGHT;
  const bottom =
    groupIndex + 1 < input.groups.length
      ? 192 + (groupIndex + 1) * 240 - BRACKET_TOP_OFFSET - BOX_HALF_STROKE
      : STOCK_TEXT_CANVAS.height;
  return {
    x: STOCK_TEXT_CANVAS.x,
    y: top,
    width: STOCK_TEXT_CANVAS.width,
    height: Math.max(0.01, bottom - top),
  };
}

function _buildRecordRoleSlot(
  context: Readonly<RecordSlotContext>,
): WrappedTextSlot {
  const { input, groupIndex, recordIndex, pose, theme } = context;
  const key = pose.isRetained ? "retained" : "alternatives";
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      DUPLICATE_REVIEW_ITEM,
      ["labels", key],
      input.labels[key],
      pose.x + 4,
      pose.y + pose.height + 16,
      pose.width - 8,
      12,
      3,
    ),
    slotId: `groups.${groupIndex}.records.${recordIndex}.role`,
  };
  return {
    ...base,
    availableBounds: _getRoleBounds(input, groupIndex, pose),
    ...getDuplicateSlotDiagnostic({
      theme,
      boxNeighbor: createDuplicateNeighbor(
        `groups.${groupIndex}.records.${recordIndex}.surface`,
        "sketch.box",
      ),
      shapeNeighbor: createDuplicateNeighbor(
        `groups.${groupIndex}.records.${recordIndex}.roleTick`,
        "sketch.shape",
      ),
      includeEntrance: true,
    }),
  };
}

function _buildOneRecordSlots(
  context: Readonly<RecordSlotContext>,
): TextSlot[] {
  const { input, group, groupIndex, recordIndex, theme } = context;
  const cardDiagnostic = getDuplicateSlotDiagnostic({
    theme,
    boxNeighbor: createDuplicateNeighbor(
      `groups.${groupIndex}.records.${recordIndex}.surface`,
      "sketch.box",
    ),
    includeEntrance: true,
  });
  const cardSlots: TextSlot[] = [
    _buildRecordLabelSlot(context),
    _buildRecordComparisonSlot(context),
    ...(input.showRecordIds ? [_buildRecordIdSlot(context)] : []),
  ].map((slot) => {
    return { ...slot, ...cardDiagnostic };
  });
  const roleSlots: TextSlot[] =
    input.finalView === "comparison-pair" && group.retainedId !== null
      ? [_buildRecordRoleSlot(context)]
      : [];
  return [...cardSlots, ...roleSlots];
}

/**
 * Declares candidate label, comparison value, optional id, and optional
 * comparison-pair role slots for one group in `getDuplicateReviewTextSlots`.
 */
export function getDuplicateReviewRecordSlots(
  options: Readonly<GroupRecordSlotsOptions>,
): TextSlot[] {
  const { input, group, groupIndex, theme } = options;
  return group.records.flatMap((record, recordIndex) => {
    const pose = getDuplicateCardSettledPose({
      input,
      group,
      groupIndex,
      record,
      recordIndex,
    });
    return _buildOneRecordSlots({
      input,
      group,
      groupIndex,
      record,
      recordIndex,
      pose,
      theme,
    });
  });
}
