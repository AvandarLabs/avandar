import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./RevisionRestore.schema";

/** Stock preset identity for Revision Restore text slots. */
export const REVISION_RESTORE_ITEM = "revision-restore";

/** Half of the literal 1 px SVG stroke used on the unboxed storage recess. */
export const REVISION_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths and corner radii for Revision Restore. */
export type RevisionThemeMetrics = {
  defaultHalf: number;
  hairlineHalf: number;
  heavyHalf: number;
  documentRadius: number;
  cardRadius: number;
};

/** Visibility flags for Revision Restore document, drawer, and cards. */
export type RevisionFramePose = {
  frame: number;
  rootVisible: boolean;
  savedVisible: readonly boolean[];
  notchesVisible: boolean;
};

type RevisionDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type RevisionSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getProgress(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame,
    authoredFrames,
  });
}

/** Returns scaled stroke half-widths and document/card corner radii. */
export function getRevisionThemeMetrics(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): RevisionThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const { stroke } = theme.semantic;
  return {
    defaultHalf: scales.stroke(stroke.default) / 2,
    hairlineHalf: scales.stroke(stroke.hairline) / 2,
    heavyHalf: scales.stroke(stroke.heavy) / 2,
    documentRadius: scales.corner(input.surface === "page" ? 5 : 22),
    cardRadius: scales.corner(9),
  };
}

/** Creates a non-text neighbor identity for Revision Restore diagnostics. */
export function createRevisionNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: REVISION_RESTORE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified travel/reveal motion diagnostics. */
export function getRevisionSlotDiagnostic(
  options: Readonly<RevisionDiagnosticOptions>,
): RevisionSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
  if (theme.semantic.sketch.box.roughness > 0) {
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

/** Samples root, history card, and change-notch visibility per frame. */
export function getRevisionTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): RevisionFramePose[] {
  const { motion } = theme.semantic;
  const scales = createVideoMotionScalesFromTokens(motion);
  const cardStagger = scales.scaleStagger(3);
  const revealAuthored = motion.reveal.duration ?? motion.panel;
  return LOOP_FRAMES.map((frame) => {
    const rootVisible = _getProgress(theme, frame, 12, revealAuthored) > 0;
    return {
      frame,
      rootVisible,
      savedVisible: input.revisions.map((_revision, index) => {
        return (
          rootVisible &&
          _getProgress(theme, frame, 16 + index * cardStagger, revealAuthored) >
            0
        );
      }),
      notchesVisible: rootVisible && input.showChangedLines && frame < 126,
    };
  });
}
