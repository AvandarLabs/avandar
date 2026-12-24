import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LOCATION_CUES } from "./locationCues";
import { ANSWER_CELL } from "./mapPlaces";
import type { ReactNode } from "react";

type Props = {
  /** The top edge of the cell. */
  y: number;
  frame: number;
  children: ReactNode;
};

/** The place for a row's answer. It is empty until the circles are whole. */
export function AnswerCell({ y, frame, children }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <SteadyRect
        data-answer-cell
        {...ANSWER_CELL}
        y={y}
        fill={color.surface}
        stroke={color.line}
      />
      <CueFadeIn
        frame={frame}
        cue={LOCATION_CUES.answers}
        last={LOCATION_CUES.answersLast}
        step="reveal"
        data-answer
      >
        {children}
      </CueFadeIn>
    </g>
  );
}
