import { Motion } from "../../../motion";
import { ChartText } from "../../graphics-charts/ChartText";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { WORD_DROP } from "./WordReveal.constants";
import type { PositionedWord, Drawing } from "./WordReveal.types";
import type { ReactNode } from "react";

type Props = Drawing & { word: PositionedWord; wordIndex: number };

/** Renders the revealing word layer for WordReveal. */
export function RevealingWord({
  word,
  id,
  wordIndex,
  motion,
  frame,
  textSlots,
  accent,
  color,
}: Readonly<Props>): ReactNode {
  return (
    <g key={word.word} clipPath={`url(#${id}-word-${wordIndex})`}>
      <g
        transform={`translate(0 ${Motion.mix({
          t: motion.ramp(
            frame,
            word.at,
            motion.rise.duration,
            motion.rise.easing,
          ),
          from: word.size * WORD_DROP,
          to: 0,
        })})`}
      >
        <ChartText
          slot={getChartSlot(textSlots, `words.${wordIndex}.word`)}
          role="title"
          fill={word.accented ? accent : color.text}
        >
          {word.word}
        </ChartText>
      </g>
    </g>
  );
}
