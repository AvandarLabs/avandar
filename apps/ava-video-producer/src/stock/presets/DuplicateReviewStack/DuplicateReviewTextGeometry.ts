import { propEq, propNotEq } from "@avandar/utils";
import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import {
  blendLinear,
  getDuplicateFoldAtFrame,
} from "./getDuplicateReviewTextSlots/getDuplicateFoldAtFrame";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  CheckedWrappedTextSlotContext,
  SingleLineTextSlot,
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./DuplicateReviewStack.schema";

/** Stock preset identity for Duplicate Review Stack slots and neighbors. */
export const DUPLICATE_REVIEW_ITEM = "duplicate-review-stack";
/** Half of the default 1 px stroke on cards, brackets, and ticks. */
export const BOX_HALF_STROKE = 0.5;
/** Authored card corner radius before theme corner scaling. */
export const DUPLICATE_CARD_CORNER = 5;
/** Height of every duplicate candidate card surface. */
export const DUPLICATE_CARD_HEIGHT = 112;
/** Width of each candidate card in stack and pre-fold states. */
export const DUPLICATE_STACK_CARD_WIDTH = 400;
/** Width of each candidate card in settled comparison-pair layout. */
export const DUPLICATE_PAIR_CARD_WIDTH = 296;
/** Vertical offset from group origin `y` to the top bar of its bracket. */
export const BRACKET_TOP_OFFSET = 73;
/** Vertical offset from group origin `y` to the bottom of bracket legs. */
export const BRACKET_LEG_BOTTOM_OFFSET = 65;
/** Horizontal offset from group origin `x` to the left leg of its bracket. */
export const BRACKET_LEFT_OFFSET = 6;
/** Initial bracket span before comparison-pair expansion. */
export const BRACKET_START_WIDTH = 432;
/** Height of the vertical tick above each comparison-pair role caption. */
export const ROLE_TICK_HEIGHT = 4;
/** Fixed baseline y-coordinate of the offset-stack alternatives caption. */
export const ALTERNATIVES_LABEL_Y = 418;
/** Vertical offset between folded alternative cards in an offset stack. */
export const FOLD_STACK_STEP_Y = 28;
/** Top y-coordinate of a group's cards in offset-stack layout. */
export const STACK_GROUP_TOP_Y = 200;

/** Unsupported geometry diagnostic fields shared across review stack slots. */
export type DuplicateReviewDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

/** Group origin coordinates in authored 960 x 600 viewBox space. */
export type DuplicateGroupPose = {
  x: number;
  y: number;
};

/** Settled candidate card box and retention metadata. */
export type DuplicateCardSettledPose = {
  x: number;
  y: number;
  width: number;
  height: number;
  isRetained: boolean;
  alternativeIndex: number;
};

type CardPoseOptions = {
  input: Input;
  group: Input["groups"][number];
  groupIndex: number;
  record: Input["groups"][number]["records"][number];
  recordIndex: number;
};

type SlotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  includeEntrance?: boolean;
};

/** Returns the initial pre-fold origin for one candidate group. */
export function getDuplicateGroupStartPose(
  groupIndex: number,
): DuplicateGroupPose {
  return { x: 44 + groupIndex * 456, y: STACK_GROUP_TOP_Y };
}

/** Returns the settled origin for one candidate group. */
export function getDuplicateGroupSettledPose(
  input: Readonly<Input>,
  groupIndex: number,
): DuplicateGroupPose {
  if (input.finalView === "comparison-pair") {
    return { x: 30, y: 192 + groupIndex * 240 };
  }
  return getDuplicateGroupStartPose(groupIndex);
}

/** Returns the highest outer y-coordinate of group 0's bracket across poses. */
export function getFirstGroupBracketTopY(input: Readonly<Input>): number {
  const minGroupY =
    input.finalView === "comparison-pair" ? 192 : STACK_GROUP_TOP_Y;
  return minGroupY - BRACKET_TOP_OFFSET - BOX_HALF_STROKE;
}

/** Returns the settled card rectangle and retention state for one candidate. */
export function getDuplicateCardSettledPose({
  input,
  group,
  groupIndex,
  record,
  recordIndex,
}: Readonly<CardPoseOptions>): DuplicateCardSettledPose {
  const isPair = input.finalView === "comparison-pair";
  const isRetained = group.retainedId === record.id;
  const alternatives =
    group.retainedId === null
      ? group.records
      : group.records.filter(propNotEq("id", group.retainedId));
  const alternativeIndex = alternatives.findIndex(propEq("id", record.id));
  const stackOffset = isRetained
    ? 0
    : (alternativeIndex + 1) * FOLD_STACK_STEP_Y;
  const sourceX = 44 + groupIndex * 456;
  const sourceY = STACK_GROUP_TOP_Y + recordIndex * 124;
  const x = isPair
    ? 30 + recordIndex * 300
    : group.retainedId === null
      ? sourceX
      : sourceX + (isRetained ? 0 : (alternativeIndex + 1) * 12);
  const y = isPair
    ? 192 + groupIndex * 240
    : group.retainedId === null
      ? sourceY
      : STACK_GROUP_TOP_Y + stackOffset;
  return {
    x,
    y,
    width: isPair ? DUPLICATE_PAIR_CARD_WIDTH : DUPLICATE_STACK_CARD_WIDTH,
    height: DUPLICATE_CARD_HEIGHT,
    isRetained,
    alternativeIndex,
  };
}

/** Creates a canonical non-text neighbor identity for review diagnostics. */
export function createDuplicateNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: DUPLICATE_REVIEW_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns rough-box, rough-shape, and entrance-easing diagnostics for one
 * `DuplicateReviewStack` slot producer.
 */
export function getDuplicateSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
  includeEntrance = false,
}: Readonly<SlotDiagnosticOptions>): DuplicateReviewDiagnostic | undefined {
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  const targetNeighbor = motionNeighbor ?? shapeNeighbor ?? boxNeighbor;
  if (!includeEntrance || !targetNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["entrance"],
    neighbors: [targetNeighbor],
  });
}

/** Returns whether a declared slot resolves to the Classic profile. */
export function isClassicDuplicateSlot(slot: Readonly<TextSlot>): boolean {
  const style = getTextStyleFromTypeStyle({
    role: slot.role,
    sizePx: slot.fontSize,
    defaultLineHeight: 1.3,
  });
  return style.ok && style.value.profile === "classic";
}

/**
 * Translates a checked wrapped review slot and its local bounds to the
 * current frame-local group or candidate pose.
 */
export function translateWrappedDuplicateSlot(
  slot: CheckedWrappedTextSlotContext,
  x: number,
  y: number,
  classicWidth?: number,
): CheckedWrappedTextSlotContext {
  const dx = x - slot.x;
  const dy = y - slot.y;
  const width =
    classicWidth !== undefined && isClassicDuplicateSlot(slot)
      ? classicWidth
      : slot.width;
  return {
    ...slot,
    x,
    y,
    width,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + dx,
          y: slot.availableBounds.y + dy,
        }
      : undefined,
  };
}

/** Returns the lowest outer card bottom for one group at reveal frame 100. */
export function getDuplicateGroupCardBottomAtFrame100({
  input,
  group,
  groupIndex,
  theme,
}: Readonly<{
  input: Input;
  group: Input["groups"][number];
  groupIndex: number;
  theme: ResolvedVideoTheme;
}>): number {
  const foldAtReveal = getDuplicateFoldAtFrame(100, theme);
  return group.records.reduce<number>((lowest, record, recordIndex) => {
    const pose = getDuplicateCardSettledPose({
      input,
      group,
      groupIndex,
      record,
      recordIndex,
    });
    const sourceY = STACK_GROUP_TOP_Y + recordIndex * 124;
    const cardY = blendLinear(foldAtReveal, sourceY, pose.y);
    return Math.max(lowest, cardY + DUPLICATE_CARD_HEIGHT + BOX_HALF_STROKE);
  }, 0);
}

/**
 * Translates a checked literal review slot and its local bounds to the
 * current frame-local candidate card pose.
 */
export function translateRawDuplicateSlot(
  slot: SingleLineTextSlot,
  x: number,
  y: number,
): SingleLineTextSlot {
  const dx = x - slot.x;
  const dy = y - slot.y;
  return {
    ...slot,
    x,
    y,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + dx,
          y: slot.availableBounds.y + dy,
        }
      : undefined,
  };
}
