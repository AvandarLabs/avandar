import { Motion } from "../../../motion";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { Text } from "../../graphics-common/Text";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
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
      ? {
          x: word.x - 2,
          y: word.y - word.size,
          width: word.width,
          height: word.size + 8,
        }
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
export function RevealingWord(props: Readonly<Props>): ReactNode {
  const fit = useRevealingWordFit(props);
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
        <Text
          role="title"
          x={props.word.x}
          y={props.word.y}
          fittedSize={props.word.size}
          fit={fit}
          fill={props.word.accented ? props.accent : props.color.text}
        >
          {props.word.word}
        </Text>
      </g>
    </g>
  );
}
