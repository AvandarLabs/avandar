import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getFirstFittingSpeechSize,
  type SpeechSize,
} from "./getFirstFittingSpeechSize";
import { SPEECH_BOTTOM, SPEECH_PADDING, SPEECH_TOP } from "./getSpeechBubble";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "../../../textFit/textFit.types";

/** What someone says, and the room there is for it. */
export type SpeechText = {
  text: string;
  /** Names the authored field. */
  fit: TextFitHint;
  /** The room the bubble has from side to side. */
  sides: { left: number; right: number };
  /** Type sizes to try, the largest first. */
  sizes: readonly [SpeechSize, ...SpeechSize[]];
};

/**
 * Measures a line of speech at the largest size its bubble has room for.
 * `SpeechBubbleText` draws the bubble around it, wherever it ends up.
 */
export function useSpeechText({
  text,
  fit,
  sides,
  sizes,
}: Readonly<SpeechText>): StockTextLayout | undefined {
  const { data } = GraphicThemeHooks.useGraphicTokens().text.graphic;
  const { x: paddingX, y: paddingY } = SPEECH_PADDING;
  const room = {
    text,
    x: (sides.left + sides.right) / 2,
    anchor: "middle" as const,
    width: sides.right - sides.left - 2 * paddingX,
    bottom: SPEECH_BOTTOM - paddingY,
    fit,
  };
  const size = getFirstFittingSpeechSize({
    sizes,
    role: data,
    room: { ...room, y: SPEECH_TOP },
  });
  return useLabelInRoom({
    ...room,
    ...size,
    // The highest the first line may stand, with room for its tallest letter.
    y: SPEECH_TOP + paddingY + size.fontSize,
  });
}
