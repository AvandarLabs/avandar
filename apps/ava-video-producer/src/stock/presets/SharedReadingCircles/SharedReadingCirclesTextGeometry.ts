import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SharedReadingCircles.schema";

/** Stock preset identity for Shared Reading Circles text slots. */
export const SHARED_READING_ITEM = "shared-reading-circles";

/** Half of the literal 1 px SVG stroke on book key circles and page turns. */
export const READING_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths for Shared Reading Circles. */
export type ReadingThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  personHalf: number;
};

/** Frame-sampled pose for one reading group's physical book. */
export type ReadingBookPose = Readonly<{
  tableX: number;
  bookX: number;
  bookY: number;
  halfWidth: number;
  pageTurn: number;
}>;
/** Frame-sampled pose for one learner and rotated chair. */
export type ReadingLearnerPose = Readonly<{
  x: number;
  y: number;
  isCarrying: boolean;
  seatAngle: number;
  seatProgress: number;
}>;
/** Complete sampled scene pose at one loop frame `0..179`. */
export type ReadingFramePose = Readonly<{
  frame: number;
  books: readonly ReadingBookPose[];
  learners: readonly ReadingLearnerPose[];
}>;
type ReadingDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "entrance" | "exit">;
  motionNeighbor?: TextSlotIdentity;
};
/** Diagnostic fields returned for unsupported Shared Reading geometry. */
export type ReadingSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;
type SideCarrierPose = Readonly<{
  x: number;
  y: number;
  bookX: number;
  bookY: number;
  isCarrying: boolean;
}>;
type LearnerGroupAssignment = Readonly<{
  groupIndex: number;
  memberIndex: number;
}>;

const PERSON_BASE_STROKE = 2.5;
const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _progress(
  theme: ResolvedVideoTheme,
  kind: "travel" | "entrance" | "exit",
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind,
    frame,
    startFrame,
    authoredFrames,
  });
}

function _getSideCarrierPose(
  theme: ResolvedVideoTheme,
  frame: number,
  groupIndex: number,
  tableX: number,
): SideCarrierPose {
  const elapsed = frame - (24 + groupIndex * 18);
  const pickupY = 210 + groupIndex * 55;
  const lift = _progress(theme, "travel", elapsed, 4, 3);
  const rise = _progress(theme, "travel", elapsed, 7, 3);
  const travel = _progress(theme, "travel", elapsed, 10, 10);
  const lower = _progress(theme, "travel", elapsed, 20, 3);
  const settle = _progress(
    theme,
    "travel",
    elapsed,
    23,
    theme.semantic.motion.press,
  );
  const x = _mix(travel, 45, tableX - 60);
  const carriedY = _mix(lower, _mix(rise, pickupY, 210), 290);
  return {
    x,
    y: _mix(settle, carriedY, 265),
    bookX: x + 60,
    bookY: carriedY + 40 * (1 - lift + lower),
    isCarrying: elapsed >= 4 && elapsed <= 23,
  };
}

function _getBookPoseAtFrame(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  groupIndex: number,
): ReadingBookPose {
  const isSide = input.startingShelf === "side";
  const tableX = getReadingTableX(input, groupIndex);
  const side = _getSideCarrierPose(theme, frame, groupIndex, tableX);
  const frontY = _mix(_progress(theme, "travel", frame, 44, 50), 250, 330);
  const bookFrame = isSide ? frame - 10 : frame;
  const opening = _progress(theme, "entrance", bookFrame, 94, 14);
  const pageTurn = _progress(theme, "entrance", bookFrame, 116, 16);
  return {
    tableX,
    bookX: isSide ? side.bookX : tableX,
    bookY: isSide ? side.bookY : frontY,
    halfWidth: 22 + 18 * opening,
    pageTurn,
  };
}

function _getSeatPosition(
  theme: ResolvedVideoTheme,
  frame: number,
  memberIndex: number,
  tableX: number,
  isSide: boolean,
): { x: number; y: number } {
  const targetX =
    tableX + (memberIndex % 2 === 0 ? -60 : 60) * (isSide ? 1 : -1);
  const targetY = memberIndex < 2 ? 265 : 395;
  if (!isSide) {
    const startY = memberIndex < 2 ? 330 : 395;
    return {
      x: targetX,
      y: _mix(_progress(theme, "travel", frame, 44, 50), startY, targetY),
    };
  }
  const initialX =
    tableX + (memberIndex === 2 ? -60 : memberIndex === 3 ? 0 : 60);
  return {
    x: _mix(_progress(theme, "travel", frame, 44, 20), initialX, targetX),
    y: _mix(_progress(theme, "travel", frame, 24, 20), 395, targetY),
  };
}

function _buildLearnerAssignments(
  input: Readonly<Input>,
): ReadonlyMap<string, LearnerGroupAssignment> {
  return new Map(
    input.readingGroups.flatMap((group, groupIndex) => {
      return group.learnerIds.map((learnerId, memberIndex) => {
        return [learnerId, { groupIndex, memberIndex }] as const;
      });
    }),
  );
}

function _getLearnerPoseAtFrame(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  { groupIndex, memberIndex }: LearnerGroupAssignment,
  books: readonly ReadingBookPose[],
): ReadingLearnerPose {
  const isSide = input.startingShelf === "side";
  const { tableX, bookY } = books[groupIndex];
  const seat = _getSeatPosition(theme, frame, memberIndex, tableX, isSide);
  const side = _getSideCarrierPose(theme, frame, groupIndex, tableX);
  const frontY =
    frame < 44
      ? _mix(_progress(theme, "travel", frame, 24, 20), 330, 210)
      : _mix(_progress(theme, "travel", frame, 94, 14), bookY - 40, 265);
  const targetY = memberIndex < 2 ? 265 : 395;
  const seatDx = (memberIndex % 2 === 0 ? 60 : -60) * (isSide ? 1 : -1);
  return {
    x: memberIndex === 0 ? (isSide ? side.x : tableX + 60) : seat.x,
    y: memberIndex === 0 ? (isSide ? side.y : frontY) : seat.y,
    isCarrying:
      memberIndex === 0 &&
      (isSide ? side.isCarrying : frame >= 44 && frame <= 94),
    seatAngle: Math.atan2(330 - targetY, seatDx),
    seatProgress: _progress(theme, "travel", frame, 44, 64),
  };
}

/** Returns the horizontal table center for `groupIndex`. */
export function getReadingTableX(
  input: Readonly<Input>,
  groupIndex: number,
): number {
  if (input.books.length === 1) {
    return 480;
  }
  const start = input.startingShelf === "side" ? 220 : 130;
  const span = input.startingShelf === "side" ? 615 : 705;
  return start + (groupIndex * span) / (input.books.length - 1);
}

/** Returns the horizontal book-caption column center for `groupIndex`. */
export function getReadingCaptionX(
  input: Readonly<Input>,
  groupIndex: number,
): number {
  return input.books.length === 1
    ? 480
    : 130 + (groupIndex * 705) / (input.books.length - 1);
}

/** Returns scaled stroke half-widths from semantic tokens. */
export function getReadingThemeMetrics(
  theme: ResolvedVideoTheme,
): ReadingThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    personHalf: scales.stroke(PERSON_BASE_STROKE) / 2,
  };
}

/** Creates a non-text neighbor identity for Shared Reading Circles. */
export function createReadingNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return { item: SHARED_READING_ITEM, slotId, fieldPath: [], tokenPath };
}

/** Returns rough-shape or uncertified motion easing diagnostics. */
export function getReadingSlotDiagnostic(
  options: Readonly<ReadingDiagnosticOptions>,
): ReadingSlotDiagnostic | undefined {
  const { theme, shapeNeighbor, motionKinds, motionNeighbor } = options;
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (!motionNeighbor || !motionKinds || motionKinds.length === 0) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples book and learner poses across every loop frame `0..179`. */
export function getReadingTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ReadingFramePose[] {
  const assignments = _buildLearnerAssignments(input);
  return LOOP_FRAMES.map((frame) => {
    const books = input.readingGroups.map((_group, groupIndex) => {
      return _getBookPoseAtFrame(input, theme, frame, groupIndex);
    });
    const learners = input.learners.map((learner) => {
      return _getLearnerPoseAtFrame(
        input,
        theme,
        frame,
        assignments.get(learner.id)!,
        books,
      );
    });
    return { frame, books, learners };
  });
}
