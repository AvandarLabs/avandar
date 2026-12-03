import {
  getMotionEasingProgressFromTheme,
  getMotionRampEndFrameFromTheme,
} from "../../../primitives/getMotionEasingProgressFromTheme";
import {
  BOX_HALF_STROKE,
  ROW_RESULT_HEIGHT,
  ROW_WIDTH,
  type JoinRowPose,
} from "../KeyedRowZipperTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";

const ZIP_CUE = 42;
const ZIP_FRAMES = 66;

type JoinRowBox = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/** Returns the final frame where zipper travel finishes under theme tempo. */
export function getJoinZipEndFrame(theme: ResolvedVideoTheme): number {
  return getMotionRampEndFrameFromTheme({
    theme,
    startFrame: ZIP_CUE,
    authoredFrames: ZIP_FRAMES,
  });
}

/** Returns the outer stroke-expanded bounding box of one row at `frame`. */
export function getJoinRowBoxAtFrame(
  pose: Readonly<JoinRowPose>,
  frame: number,
  theme: ResolvedVideoTheme,
): JoinRowBox {
  const progress = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: ZIP_CUE,
    authoredFrames: ZIP_FRAMES,
  });
  const x = pose.sourceX + (pose.targetX - pose.sourceX) * progress;
  const y = pose.sourceY + (pose.targetY - pose.sourceY) * progress;
  const height =
    ROW_RESULT_HEIGHT + (pose.targetHeight - ROW_RESULT_HEIGHT) * progress;
  return {
    left: x - BOX_HALF_STROKE,
    right: x + ROW_WIDTH + BOX_HALF_STROKE,
    top: y - BOX_HALF_STROKE,
    bottom: y + height + BOX_HALF_STROKE,
  };
}
