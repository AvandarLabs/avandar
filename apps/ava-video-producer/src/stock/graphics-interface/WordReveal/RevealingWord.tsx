import { Motion } from "../../../motion";
import { ChartText } from "../../graphics-charts/ChartText";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { WORD_DROP } from "./WordReveal.constants";
import type { PositionedWord, Drawing } from "./WordReveal.types";
import type { ReactNode } from "react";

type Props = Drawing & { word: PositionedWord; wordIndex: number };

/** Renders the revealing word layer for WordReveal. */
export function RevealingWord(props: Readonly<Props>): ReactNode {
  return (
    <g
      key={props.word.word}
      clipPath={`url(#${props.id}-word-${props.wordIndex})`}
    >
      <g
        transform={`translate(0 ${Motion.mix({
          t: props.motion.ramp(
            props.frame,
            props.word.at,
            props.motion.rise.duration,
            props.motion.rise.easing,
          ),
          from: props.word.size * WORD_DROP,
          to: 0,
        })})`}
      >
        <ChartText
          slot={getChartSlot(props.textSlots, `words.${props.wordIndex}.word`)}
          role="title"
          fill={props.word.accented ? props.accent : props.color.text}
        >
          {props.word.word}
        </ChartText>
      </g>
    </g>
  );
}
