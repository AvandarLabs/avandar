import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CENTER_X } from "./conflictLayout.constants";
import {
  MARK_GONE_BY,
  MARK_LEAVES,
  QUALIFIER_READ_BY,
  QUESTION_CUE,
  QUESTION_GONE_BY,
  QUESTION_READ_BY,
} from "./conflictSchedule";
import { getCueOpacity } from "./getCueOpacity";
import { QuestionMark } from "./QuestionMark";
import type { PlacedLabel } from "./useConflictLayout";
import type { ReactNode } from "react";

type Props = { frame: number; label: PlacedLabel };

/**
 * The opening question over the panels and its mark between them. The mark
 * leaves once both claims were read, and the question once it is answered.
 */
export function ContextQuestion({ frame, label }: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const { duration, easing } = reveal;
  const arrival = getCueOpacity({
    frame,
    cue: QUESTION_CUE,
    fullBy: QUESTION_READ_BY,
    step: reveal,
  });
  const markLeaving = getSteadyProgress({
    frame,
    from: MARK_LEAVES - 1,
    to: Math.min(MARK_GONE_BY, MARK_LEAVES - 1 + duration),
    easing,
  });
  const questionLeaving = getSteadyProgress({
    frame,
    from: QUALIFIER_READ_BY,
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
      <QuestionMark opacity={arrival * (1 - markLeaving)} />
    </>
  );
}
