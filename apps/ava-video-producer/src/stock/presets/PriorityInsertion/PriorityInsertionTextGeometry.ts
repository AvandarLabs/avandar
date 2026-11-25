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
import type { Input } from "./PriorityInsertion.schema";

/** Stock preset identity for Priority Insertion text slots. */
export const PRIORITY_INSERTION_ITEM = "priority-insertion";

/** Half of the literal 1 px SVG stroke used on cards, slots, and guides. */
export const PRIORITY_UNIT_HALF_STROKE = 0.5;

/** Scaled corner radii for Priority Insertion cards and original slots. */
export type PriorityThemeMetrics = {
  cardRadius: number;
  slotRadius: number;
};

/** Visibility and card coordinates for Priority Insertion at one loop frame. */
export type PriorityFramePose = {
  frame: number;
  headerVisible: boolean;
  bracketVisible: boolean;
  incomingVisible: boolean;
  queueVisible: readonly boolean[];
  queueYs: readonly number[];
  incomingX: number;
  incomingY: number;
  insertionIndex: number;
  insertionY: number;
};

type PriorityDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type PrioritySlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _getProgress(
  theme: ResolvedVideoTheme,
  kind: "travel" | "reveal",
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

/** Returns scaled corner radii from the active video theme. */
export function getPriorityThemeMetrics(
  theme: ResolvedVideoTheme,
): PriorityThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    cardRadius: scales.corner(6),
    slotRadius: scales.corner(theme.semantic.corner.cell),
  };
}

/** Creates a non-text neighbor identity for Priority Insertion diagnostics. */
export function createPriorityNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: PRIORITY_INSERTION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified travel/reveal motion diagnostics. */
export function getPrioritySlotDiagnostic(
  options: Readonly<PriorityDiagnosticOptions>,
): PrioritySlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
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
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel", "reveal"],
    neighbors: [motionNeighbor],
  });
}

/** Samples visibility and animated card positions across all 180 frames. */
export function getPriorityTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): PriorityFramePose[] {
  const { motion } = theme.semantic;
  const scales = createVideoMotionScalesFromTokens(motion);
  const staggerList = scales.scaleStagger(motion.stagger.list);
  const insertionIndex = input.queue.findIndex(
    propEq("id", input.insertBeforeId),
  );
  const insertionY = 190 + 58 * insertionIndex;
  return LOOP_FRAMES.map((frame) => {
    const shift = _getProgress(theme, "travel", frame, 64, 44);
    const spur = _getProgress(theme, "travel", frame, 108, 12);
    const incoming = _getProgress(theme, "travel", frame, 120, 12);
    const bracketVisible = _getProgress(theme, "reveal", frame, 38, 26) > 0;
    return {
      frame,
      headerVisible: _getProgress(theme, "reveal", frame, 12, 26) > 0,
      bracketVisible,
      incomingVisible: bracketVisible,
      queueVisible: input.queue.map((_item, index) => {
        return (
          _getProgress(
            theme,
            "reveal",
            frame,
            12 + index * staggerList,
            motion.hero,
          ) > 0
        );
      }),
      queueYs: input.queue.map((_item, index) => {
        return 190 + 58 * (index + (index >= insertionIndex ? shift : 0));
      }),
      incomingX: _mix(incoming, 580, 100),
      incomingY: _mix(spur, 276, insertionY),
      insertionIndex,
      insertionY,
    };
  });
}
