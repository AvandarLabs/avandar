import { Motion } from "../../../motion";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { Text } from "../../graphics-common/Text";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getWordMaskFromPosition } from "./getWordMaskFromPosition";
import { WORD_DROP } from "./WordReveal.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { PositionedWord, Drawing } from "./WordReveal.types";
import type { ReactNode } from "react";

type Props = Drawing & { word: PositionedWord; wordIndex: number };

function useRevealingWordFit({
  word,
  wordIndex,
}: Pick<Props, "word" | "wordIndex">): TextFitHint {
  const { title } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  // The fixed mask deliberately clips the word in transit. Its settled ink
  // must fit the same mask once the reveal is complete.
  const bounds =
    VIDEO_FONT_REGISTRY[title.fontId].source === "curated"
      ? getWordMaskFromPosition(word)
      : undefined;
  return {
    slotId: `words.${wordIndex}.word`,
    fieldPath: ["words", wordIndex, "word"],
    width: word.width,
    classicReference: {
      fontId: "arial",
      fontSize: word.size,
      width: word.width,
    },
    bounds,
  };
}

/** Renders the revealing word layer for WordReveal. */
export function RevealingWord({
  word,
  wordIndex,
  id,
  motion,
  frame,
  accent,
  color,
}: Readonly<Props>): ReactNode {
  const fit = useRevealingWordFit({ word, wordIndex });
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
        <Text
          role="title"
          x={word.x}
          y={word.y}
          fittedSize={word.size}
          fit={fit}
          fill={word.accented ? accent : color.text}
        >
          {word.word}
        </Text>
      </g>
    </g>
  );
}
