import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GROUPING_CUES } from "./groupingCues";

/** The heaviest border that leaves the words in its squares free. */
const HEAVIEST = 6;
/** How much heavier the borders get as they answer their numbers. */
const ANSWER = 0.5;
/** How long before its cue a move sets out, so that the cue frame shows it. */
const LEAD = 0.25;

type BorderPose = {
  grouping: 0 | 1;
  /** How much of every edge is drawn. */
  progress: number;
  opacity: number;
  strokeWidth: number;
};

/** The borders that can be seen on a frame. Each stays on its own edges. */
export function useBorderPoses(frame: number): BorderPose[] {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(scales.stroke(stroke.heavy), HEAVIEST);
  const { firstLeaves, firstGone, nextBorders, nextDrawn } = GROUPING_CUES;
  const left = getForwardProgress({
    frame,
    from: firstLeaves,
    to: Math.min(firstLeaves + motion.word, firstGone),
    easing: motion.dissolve.easing,
  });
  const drawn = getSteadyProgress({
    frame,
    from: nextBorders - LEAD,
    to: nextDrawn,
    easing: motion.drawOn.easing,
  });
  const { nextValues, settled } = GROUPING_CUES;
  const answered = Math.min(
    1,
    Math.max(0, (frame - nextValues) / (settled - nextValues)),
  );
  const answer = 1 + ANSWER * Math.sin(Math.PI * answered);
  const firstPose: BorderPose = {
    grouping: 0,
    progress: 1,
    opacity: 1 - left,
    strokeWidth,
  };
  const nextPose: BorderPose = {
    grouping: 1,
    progress: drawn,
    opacity: 1,
    strokeWidth:
      answered < 1 ? Math.min(strokeWidth * answer, HEAVIEST) : strokeWidth,
  };
  return [firstPose, nextPose].filter(({ progress, opacity }) => {
    return progress > 0 && opacity > 0;
  });
}
