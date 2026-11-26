import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ResidentBudgetBallots.schema";

/** Stock preset identity for Resident Budget Ballots text slots. */
export const RESIDENT_BALLOTS_ITEM = "resident-budget-ballots";

/** Half-width of unscaled 1 px SVG strokes in Resident Budget Ballots. */
export const BALLOT_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths and corner radii for ballot scene geometry. */
export type BallotThemeMetrics = {
  emphasisHalf: number;
  heavyHalf: number;
  personHalf: number;
  boxRadius: number;
  paperRadius: number;
};

/** Physical pose and state of one ballot paper at one integer frame. */
export type BallotPaperPose = {
  x: number;
  y: number;
  width: number;
  height: number;
  sourceX: number;
  cast: number;
  unfold: number;
  isHandling: boolean;
  hasPrivacyScreen: boolean;
};

/** Complete box, tally offset, and paper poses at one integer frame. */
export type BallotFramePose = {
  frame: number;
  boxLift: number;
  boxOpacity: number;
  displayOffset: number;
  papers: BallotPaperPose[];
};

/** Geometry diagnostic fields attached to a ballot text slot. */
export type BallotSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type BallotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "exit" | "entrance">;
  motionNeighbor?: TextSlotIdentity;
};

type BallotTallyTarget = {
  targetX: number;
  targetY: number;
  targetWidth: number;
  targetHeight: number;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getBallotTallyTarget(
  input: Readonly<Input>,
  index: number,
): BallotTallyTarget {
  const ballot = input.ballots[index];
  const columnWidth = 864 / (input.projects.length + 1);
  const column =
    ballot.projectId === null
      ? input.projects.length
      : input.projects.findIndex((project) => {
          return project.id === ballot.projectId;
        });
  const row = input.ballots.slice(0, index).filter((candidate) => {
    return candidate.projectId === ballot.projectId;
  }).length;
  const isRows = input.tallyArrangement === "rows";
  return {
    targetX:
      48 + column * columnWidth + (isRows ? (row % 2) * (columnWidth / 2) : 0),
    targetY: 294 + (isRows ? Math.floor(row / 2) * 62 : row * 32),
    targetWidth: isRows ? columnWidth / 2 - 10 : columnWidth - 16,
    targetHeight: isRows ? 54 : 31,
  };
}

function _getPaperPoseAtFrame(
  input: Readonly<Input>,
  index: number,
  frame: number,
  theme: ResolvedVideoTheme,
  scales: Readonly<{ scaleStagger: (frames: number) => number }>,
): BallotPaperPose {
  const ballot = input.ballots[index];
  const target = _getBallotTallyTarget(input, index);
  const sourceX = 60 + index * 106;
  const listStagger = scales.scaleStagger(theme.semantic.motion.stagger.list);
  const cast =
    ballot.projectId === null
      ? 0
      : getMotionEasingProgressFromTheme({
          theme,
          kind: "travel",
          frame,
          startFrame: 40 + index * scales.scaleStagger(3),
          authoredFrames: 14,
        });
  const lift =
    ballot.projectId === null
      ? 0
      : getMotionEasingProgressFromTheme({
          theme,
          kind: "travel",
          frame,
          startFrame: 84 + index * listStagger,
          authoredFrames: theme.semantic.motion.whip,
        });
  const unfold = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 112 + index * listStagger,
    authoredFrames: 10,
  });
  const castX = sourceX + (440 + index * 4 - sourceX) * cast;
  const castY = 118 + (264 - 118) * cast;
  const liftedY = castY + (206 - castY) * lift;
  return {
    x: castX + (target.targetX - castX) * unfold,
    y: liftedY + (target.targetY - liftedY) * unfold,
    width: 32 + (target.targetWidth - 32) * unfold,
    height: 40 + (target.targetHeight - 40) * unfold,
    sourceX,
    cast,
    unfold,
    isHandling: frame >= 16 + index * 2 && frame <= 54 + index * 3,
    hasPrivacyScreen: cast === 0 && frame < 40 + index * 3,
  };
}

/** Returns scaled stroke half-widths and corner radii for ballot geometry. */
export function getBallotThemeMetrics(
  theme: ResolvedVideoTheme,
): BallotThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    personHalf: (scales.stroke(2.5) * 28) / 96,
    boxRadius: scales.corner(6),
    paperRadius: scales.corner(3),
  };
}

/** Creates a non-text neighbor identity for ballot geometry diagnostics. */
export function createBallotNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: RESIDENT_BALLOTS_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getBallotSlotDiagnostic(
  options: Readonly<BallotDiagnosticOptions>,
): BallotSlotDiagnostic | undefined {
  const {
    theme,
    boxNeighbor,
    shapeNeighbor,
    motionKinds = ["travel", "exit"],
    motionNeighbor,
  } = options;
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
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/**
 * Computes exact SVG miter half-stroke outset (`strokeMiterlimit="4"`) for a
 * corner formed by incoming vector `(inX, inY)` and outgoing `(outX, outY)`.
 */
export function getSvgMiterOutset(
  options: Readonly<{
    inX: number;
    inY: number;
    outX: number;
    outY: number;
    halfStroke: number;
  }>,
): number {
  const { inX, inY, outX, outY, halfStroke } = options;
  const inLen = Math.hypot(inX, inY);
  const outLen = Math.hypot(outX, outY);
  if (inLen === 0 || outLen === 0) {
    return halfStroke;
  }
  const unitInX = inX / inLen;
  const unitInY = inY / inLen;
  const unitOutX = outX / outLen;
  const unitOutY = outY / outLen;
  const sinHalfAngle = Math.hypot(unitInX - unitOutX, unitInY - unitOutY) / 2;
  if (sinHalfAngle <= 0 || 1 / sinHalfAngle > 4) {
    return halfStroke;
  }
  return halfStroke / sinHalfAngle;
}

/** Samples box lid lift, tally offset, and paper poses across 180 frames. */
export function getBallotTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): BallotFramePose[] {
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  return LOOP_FRAMES.map((frame) => {
    const boxLift =
      48 *
      getMotionEasingProgressFromTheme({
        theme,
        kind: "travel",
        frame,
        startFrame: 76,
        authoredFrames: theme.semantic.motion.whip,
      });
    const boxOpacity =
      1 -
      getMotionEasingProgressFromTheme({
        theme,
        kind: "exit",
        frame,
        startFrame: 108,
        authoredFrames: theme.semantic.motion.press,
      });
    const displayOffset =
      256 *
      (1 -
        getMotionEasingProgressFromTheme({
          theme,
          kind: "exit",
          frame,
          startFrame: 84,
          authoredFrames: 24,
        }));
    return {
      frame,
      boxLift,
      boxOpacity,
      displayOffset,
      papers: input.ballots.map((_ballot, index) => {
        return _getPaperPoseAtFrame(input, index, frame, theme, scales);
      }),
    };
  });
}
