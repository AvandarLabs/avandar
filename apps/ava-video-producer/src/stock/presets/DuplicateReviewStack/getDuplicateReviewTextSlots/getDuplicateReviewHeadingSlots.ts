import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  ALTERNATIVES_LABEL_Y,
  BOX_HALF_STROKE,
  BRACKET_LEFT_OFFSET,
  BRACKET_LEG_BOTTOM_OFFSET,
  BRACKET_START_WIDTH,
  BRACKET_TOP_OFFSET,
  createDuplicateNeighbor,
  DUPLICATE_CARD_HEIGHT,
  DUPLICATE_REVIEW_ITEM,
  DUPLICATE_STACK_CARD_WIDTH,
  FOLD_STACK_STEP_Y,
  getDuplicateGroupCardBottomAtFrame100,
  getDuplicateGroupSettledPose,
  getDuplicateGroupStartPose,
  getDuplicateSlotDiagnostic,
  getFirstGroupBracketTopY,
  STACK_GROUP_TOP_Y,
  type DuplicateGroupPose,
} from "../DuplicateReviewTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../DuplicateReviewStack.schema";

type TitleSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type GroupHeadingOptions = {
  input: Input;
  group: Input["groups"][number];
  groupIndex: number;
  theme: ResolvedVideoTheme;
};

function _getHeaderBounds(input: Readonly<Input>): StockTextRectangle {
  const bottom = getFirstGroupBracketTopY(input);
  return {
    x: STOCK_TEXT_CANVAS.x,
    y: STOCK_TEXT_CANVAS.y,
    width: STOCK_TEXT_CANVAS.width,
    height: Math.max(0.01, bottom - STOCK_TEXT_CANVAS.y),
  };
}

/**
 * Declares `title` and `comparisonFieldLabel` for
 * `getDuplicateReviewTextSlots`.
 */
export function getDuplicateReviewTitleSlots({
  input,
  theme,
}: Readonly<TitleSlotsOptions>): [WrappedTextSlot, WrappedTextSlot] {
  const bounds = _getHeaderBounds(input);
  const diagnostic = getDuplicateSlotDiagnostic({
    theme,
    shapeNeighbor: createDuplicateNeighbor("groups.0.bracket", "sketch.shape"),
    includeEntrance: input.finalView === "comparison-pair",
  });
  const titleSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      DUPLICATE_REVIEW_ITEM,
      ["title"],
      input.title,
      44,
      50,
      872,
      24,
      2,
    ),
    availableBounds: bounds,
    ...diagnostic,
  };
  const comparisonSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      DUPLICATE_REVIEW_ITEM,
      ["comparisonFieldLabel"],
      input.comparisonFieldLabel,
      44,
      110,
      872,
      14,
      1,
    ),
    availableBounds: bounds,
    ...diagnostic,
  };
  return [titleSlot, comparisonSlot];
}

function _getGroupHeaderBounds(
  slot: WrappedTextSlot,
  startPose: Readonly<DuplicateGroupPose>,
  settledPose: Readonly<DuplicateGroupPose>,
): StockTextRectangle {
  const legBottomY = settledPose.y - BRACKET_LEG_BOTTOM_OFFSET;
  const overlapsLegs = getStockSlotLineBounds(slot).some((line) => {
    return line.yMin < legBottomY;
  });
  const canvasLeftOffset = Math.max(-startPose.x, -settledPose.x);
  const canvasRightOffset = Math.min(
    STOCK_TEXT_CANVAS.width - startPose.x,
    STOCK_TEXT_CANVAS.width - settledPose.x,
  );
  const legLeftOffset = -BRACKET_LEFT_OFFSET + BOX_HALF_STROKE;
  const legRightOffset =
    -BRACKET_LEFT_OFFSET + BRACKET_START_WIDTH - BOX_HALF_STROKE;
  const left =
    settledPose.x +
    (overlapsLegs
      ? Math.max(canvasLeftOffset, legLeftOffset)
      : canvasLeftOffset);
  const right =
    settledPose.x +
    (overlapsLegs
      ? Math.min(canvasRightOffset, legRightOffset)
      : canvasRightOffset);
  const top = settledPose.y - BRACKET_TOP_OFFSET + BOX_HALF_STROKE;
  const bottom = settledPose.y - BOX_HALF_STROKE;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

function _buildGroupAlternativesBounds(
  input: Readonly<Input>,
  group: Input["groups"][number],
  groupIndex: number,
  theme: ResolvedVideoTheme,
): StockTextRectangle {
  const alternativesCount = group.records.length - 1;
  const settledTop =
    STACK_GROUP_TOP_Y +
    alternativesCount * FOLD_STACK_STEP_Y +
    DUPLICATE_CARD_HEIGHT +
    BOX_HALF_STROKE;
  const frame100Top = getDuplicateGroupCardBottomAtFrame100({
    input,
    group,
    groupIndex,
    theme,
  });
  const top = Math.max(settledTop, frame100Top);
  const otherIndex = groupIndex === 0 ? 1 : 0;
  const otherGroup = input.groups[otherIndex];
  const otherIsUnresolved =
    otherGroup !== undefined && otherGroup.retainedId === null;
  const left =
    groupIndex === 1 && otherIsUnresolved
      ? 44 + DUPLICATE_STACK_CARD_WIDTH + BOX_HALF_STROKE
      : STOCK_TEXT_CANVAS.x;
  const right =
    groupIndex === 0 && otherIsUnresolved
      ? 500 - BOX_HALF_STROKE
      : STOCK_TEXT_CANVAS.width;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, STOCK_TEXT_CANVAS.height - top),
  };
}

function _buildAlternativesSlot({
  input,
  group,
  groupIndex,
  theme,
}: Readonly<GroupHeadingOptions>): WrappedTextSlot {
  const x = 44 + groupIndex * 456;
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      DUPLICATE_REVIEW_ITEM,
      ["labels", "alternatives"],
      input.labels.alternatives,
      x,
      ALTERNATIVES_LABEL_Y,
      416,
      12,
      1,
    ),
    slotId: `groups.${groupIndex}.alternatives`,
  };
  const diagnostic = getDuplicateSlotDiagnostic({
    theme,
    boxNeighbor: createDuplicateNeighbor(
      `groups.${groupIndex}.records.${group.records.length - 1}.surface`,
      "sketch.box",
    ),
    includeEntrance: true,
  });
  return {
    ...base,
    availableBounds: _buildGroupAlternativesBounds(
      input,
      group,
      groupIndex,
      theme,
    ),
    ...diagnostic,
  };
}

function _buildDecisionSlot(
  options: Readonly<GroupHeadingOptions>,
  startPose: Readonly<DuplicateGroupPose>,
  settledPose: Readonly<DuplicateGroupPose>,
  diagnostic: ReturnType<typeof getDuplicateSlotDiagnostic>,
): WrappedTextSlot {
  const { input, group, groupIndex, theme } = options;
  const key = group.retainedId !== null ? "retained" : "unresolved";
  const baseDecision: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      DUPLICATE_REVIEW_ITEM,
      ["labels", key],
      input.labels[key],
      settledPose.x,
      settledPose.y - 22,
      416,
      12,
      1,
    ),
    slotId: `groups.${groupIndex}.decision`,
  };
  return {
    ...baseDecision,
    availableBounds: _getGroupHeaderBounds(
      baseDecision,
      startPose,
      settledPose,
    ),
    ...diagnostic,
  };
}

/**
 * Declares `groups.<index>.label`, optional `.decision`, and optional
 * `.alternatives` slots for `getDuplicateReviewTextSlots`.
 */
export function getDuplicateReviewGroupHeadingSlots(
  options: Readonly<GroupHeadingOptions>,
): WrappedTextSlot[] {
  const { input, group, groupIndex, theme } = options;
  const isPair = input.finalView === "comparison-pair";
  const isResolved = group.retainedId !== null;
  const startPose = getDuplicateGroupStartPose(groupIndex);
  const settledPose = getDuplicateGroupSettledPose(input, groupIndex);
  const diagnostic = getDuplicateSlotDiagnostic({
    theme,
    boxNeighbor: createDuplicateNeighbor(
      `groups.${groupIndex}.records.0.surface`,
      "sketch.box",
    ),
    shapeNeighbor: createDuplicateNeighbor(
      `groups.${groupIndex}.bracket`,
      "sketch.shape",
    ),
    includeEntrance: isPair || isResolved,
  });
  const baseLabel = getStockLabelSlot(
    theme,
    DUPLICATE_REVIEW_ITEM,
    ["groups", groupIndex, "label"],
    group.label,
    settledPose.x,
    settledPose.y - 50,
    416,
    14,
    1,
  );
  const labelSlot: WrappedTextSlot = {
    ...baseLabel,
    availableBounds: _getGroupHeaderBounds(baseLabel, startPose, settledPose),
    ...diagnostic,
  };
  const decisionSlots =
    !isPair || !isResolved
      ? [_buildDecisionSlot(options, startPose, settledPose, diagnostic)]
      : [];
  const alternativesSlots =
    isResolved && !isPair ? [_buildAlternativesSlot(options)] : [];
  return [labelSlot, ...decisionSlots, ...alternativesSlots];
}
