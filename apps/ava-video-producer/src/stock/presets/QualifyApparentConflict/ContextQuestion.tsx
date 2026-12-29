import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getCueOpacity } from "../../primitives/getCueOpacity";
import { getProgressFromCue } from "../../primitives/getProgressFromCue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CENTER_X } from "./conflictLayout.constants";
import {
  MARK_GONE_BY,
  MARK_LEAVES,
  QUESTION_CUE,
  QUESTION_GONE_BY,
  QUESTION_LEAVES,
  QUESTION_READ_BY,
} from "./conflictSchedule";
import { QuestionMark } from "./QuestionMark";
import type { PlacedLabel } from "./useConflictLayout";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  label: PlacedLabel;
  /** The share of the theme's size that the mark has room for. */
  markScale: number;
};

/**
 * The opening question over the panels and its mark between them. The mark
 * leaves once both claims were read, and the question once it is answered.
 */
export function ContextQuestion({
  frame,
  label,
  markScale,
}: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const { duration, easing } = reveal;
  const arrival = getCueOpacity({
    frame,
    cue: QUESTION_CUE,
    fullBy: QUESTION_READ_BY,
    step: reveal,
  });
  const markLeaving = getProgressFromCue({
    frame,
    cue: MARK_LEAVES,
    to: Math.min(MARK_GONE_BY, MARK_LEAVES - 1 + duration),
    easing,
  });
  const questionLeaving = getProgressFromCue({
    frame,
    cue: QUESTION_LEAVES,
    to: QUESTION_GONE_BY,
    easing,
  });
  return (
    <>
      <g opacity={arrival * (1 - questionLeaving)}>
        <PaintedFitText
          fitted={label.fitted}
          position={{ x: CENTER_X, y: label.y }}
        />
      </g>
      <QuestionMark opacity={arrival * (1 - markLeaving)} scale={markScale} />
    </>
  );
}
