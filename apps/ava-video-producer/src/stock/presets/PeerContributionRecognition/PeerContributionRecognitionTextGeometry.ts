import { propEq } from "@avandar/utils";
import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./PeerContributionRecognition.schema";

/** Stock preset identity for Peer Contribution Recognition text slots. */
export const RECOGNITION_ITEM = "peer-contribution-recognition";
/** Half of the literal 1 px stroke on boxes, anchor, tails, and tabs. */
export const RECOGNITION_UNIT_HALF_STROKE = 0.5;
/** Scale factor applied by `PersonGlyph` when `size = 76`. */
export const RECOGNITION_PERSON_SCALE = 76 / 48;
/** Exact miter-join bottom y of the spoken `M800 120 l10 18 l10 -18` tail. */
export const RECOGNITION_TAIL_MITER_BOTTOM =
  138 + (RECOGNITION_UNIT_HALF_STROKE * Math.hypot(10, 18)) / 10;

/** Scaled strokes and acknowledgment corner radii from the resolved theme. */
export type RecognitionThemeMetrics = {
  defaultHalf: number;
  heavyHalf: number;
  repairHalf: number;
  personStrokeHalf: number;
  spokenCornerRadius: number;
  writtenCornerRadius: number;
};

/** Complete visibility and hand/eye coordinates at one loop frame. */
export type RecognitionFramePose = {
  frame: number;
  peopleGlyphsVisible: boolean;
  namesVisible: boolean;
  anchorVisible: boolean;
  responseVisible: boolean;
  objectsVisible: boolean[];
  handX: number;
  handY: number;
  eyeX: number;
};

type RecognitionDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "reveal">;
};

type RecognitionSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type FramePoseOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
  frame: number;
  listStagger: number;
  focusedX: number;
};

const NAMES_FRAMES = 14;
const ARM_FRAMES = 24;
const ACKNOWLEDGE_FRAMES = 20;
const SPOKEN_CORNER = 20;
const WRITTEN_CORNER = 2;
const REPAIR_STROKE = 6;
const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Returns scaled stroke half-widths and acknowledgment corner radii. */
export function getRecognitionThemeMetrics(
  theme: ResolvedVideoTheme,
): RecognitionThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    repairHalf: scales.stroke(REPAIR_STROKE) / 2,
    personStrokeHalf: (scales.stroke(2.5) / 2) * RECOGNITION_PERSON_SCALE,
    spokenCornerRadius: scales.corner(SPOKEN_CORNER),
    writtenCornerRadius: scales.corner(WRITTEN_CORNER),
  };
}

/** Returns the horizontal origin of one contribution card. */
export function getRecognitionObjectX(count: number, index: number): number {
  return count === 1 ? 400 : 300 + index * 220;
}

/** Creates a non-text neighbor identity for recognition diagnostics. */
export function createRecognitionNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: RECOGNITION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getRecognitionSlotDiagnostic(
  options: Readonly<RecognitionDiagnosticOptions>,
): RecognitionSlotDiagnostic | undefined {
  const {
    theme,
    boxNeighbor,
    shapeNeighbor,
    motionNeighbor,
    motionKinds = ["travel", "reveal"],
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

function _isRevealVisible(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): boolean {
  return (
    getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame,
      authoredFrames,
    }) > 0
  );
}

function _getFramePose(
  options: Readonly<FramePoseOptions>,
): RecognitionFramePose {
  const { input, theme, frame, listStagger, focusedX } = options;
  const { motion } = theme.semantic;
  const revealDur = motion.reveal.duration ?? motion.panel;
  const point = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 45,
    authoredFrames: ARM_FRAMES,
  });
  const turn = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 89,
    authoredFrames: ARM_FRAMES,
  });
  const pointedX = 788 + (focusedX + 80 - 788) * point;
  const pointedY = 315 + (330 - 315) * point;
  const anchorAlpha = theme.atomic.opacity["60"];
  return {
    frame,
    peopleGlyphsVisible: _isRevealVisible(theme, frame, 12, revealDur),
    namesVisible: _isRevealVisible(theme, frame, 12, NAMES_FRAMES),
    anchorVisible:
      anchorAlpha > 0 && _isRevealVisible(theme, frame, 67, ACKNOWLEDGE_FRAMES),
    responseVisible: _isRevealVisible(theme, frame, 89, ACKNOWLEDGE_FRAMES),
    objectsVisible: input.contributions.map((_item, index) => {
      return _isRevealVisible(
        theme,
        frame,
        16 + index * listStagger,
        revealDur,
      );
    }),
    handX: pointedX + (195 - pointedX) * turn,
    handY: pointedY + (300 - pointedY) * turn,
    eyeX: 803 + (799 - 803) * turn,
  };
}

function _buildPoseKey(pose: Readonly<RecognitionFramePose>): string {
  return [
    pose.peopleGlyphsVisible,
    pose.namesVisible,
    pose.anchorVisible,
    pose.responseVisible,
    pose.objectsVisible.join(","),
    pose.handX,
    pose.handY,
    pose.eyeX,
  ].join("|");
}

/**
 * Evaluates deduplicated visibility and hand-pose snapshots across frames
 * `0..179` for `peer-contribution-recognition`.
 */
export function getPeerRecognitionTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): RecognitionFramePose[] {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const listStagger = scaleStagger(theme.semantic.motion.stagger.list);
  const focusedIndex = Math.max(
    0,
    input.contributions.findIndex(propEq("id", input.focusedContributionId)),
  );
  const focusedX = getRecognitionObjectX(
    input.contributions.length,
    focusedIndex,
  );
  const seen = new Set<string>();
  return LOOP_FRAMES.flatMap((frame) => {
    const pose = _getFramePose({ input, theme, frame, listStagger, focusedX });
    const key = _buildPoseKey(pose);
    if (seen.has(key)) {
      return [];
    }
    seen.add(key);
    return [pose];
  });
}
