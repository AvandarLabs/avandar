import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  SHARED_READING_ITEM,
  getReadingThemeMetrics,
  getReadingTimelineFromTheme,
} from "../SharedReadingCirclesTextGeometry";
import {
  getReadingBookSlots,
  type ReadingBuildContext,
} from "./getReadingBookSlots";
import { getReadingClearanceRelations } from "./getReadingClearanceRelations";
import { getReadingLearnerSlots } from "./getReadingLearnerSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SharedReadingCircles.schema";

type CenteredHeadingSlotOptions = {
  theme: ResolvedVideoTheme;
  path: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  maxWidth: number;
  size: number;
  maxLines: number;
};

function _createCenteredHeadingSlot(
  options: Readonly<CenteredHeadingSlotOptions>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      options.theme,
      SHARED_READING_ITEM,
      options.path,
      options.text,
      options.x,
      options.y,
      options.maxWidth,
      options.size,
      options.maxLines,
    ),
    anchor: "middle",
  };
}

function _getTopCountSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  if (!input.showGroupCounts) {
    return [];
  }
  return [
    _createCenteredHeadingSlot({
      theme,
      path: ["counts", "books"],
      text: String(input.books.length),
      x: 250,
      y: 78,
      maxWidth: 410,
      size: 24,
      maxLines: 1,
    }),
    _createCenteredHeadingSlot({
      theme,
      path: ["counts", "learners"],
      text: String(input.learners.length),
      x: 710,
      y: 78,
      maxWidth: 410,
      size: 24,
      maxLines: 1,
    }),
  ];
}

function _getHeadingSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return [
    _createCenteredHeadingSlot({
      theme,
      path: ["labels", "books"],
      text: input.labels.books,
      x: 250,
      y: 27,
      maxWidth: 410,
      size: 14,
      maxLines: 2,
    }),
    _createCenteredHeadingSlot({
      theme,
      path: ["labels", "class"],
      text: input.labels.class,
      x: 710,
      y: 27,
      maxWidth: 410,
      size: 14,
      maxLines: 2,
    }),
    ..._getTopCountSlots(input, theme),
    _createCenteredHeadingSlot({
      theme,
      path: ["labels", "readers"],
      text: input.labels.readers,
      x: 480,
      y: 103,
      maxWidth: 850,
      size: 14,
      maxLines: 1,
    }),
  ];
}

function _getCaptionSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      SHARED_READING_ITEM,
      ["caption"],
      input.caption,
      480,
      580,
      850,
      14,
      1,
    ),
    anchor: "middle",
  };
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

/**
 * Declares heading, optional count, book key, book caption, moving learner
 * badge, roster, and footer slots for `shared-reading-circles`.
 */
export function getSharedReadingCirclesTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: ReadingBuildContext = {
    input,
    theme,
    timeline: getReadingTimelineFromTheme(input, theme),
    metrics: getReadingThemeMetrics(theme),
  };
  const slots = [
    ..._getHeadingSlots(input, theme),
    ...getReadingBookSlots(context),
    ...getReadingLearnerSlots(context),
    _getCaptionSlot(input, theme),
  ];
  return withStockTextClearance(slots, getReadingClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
