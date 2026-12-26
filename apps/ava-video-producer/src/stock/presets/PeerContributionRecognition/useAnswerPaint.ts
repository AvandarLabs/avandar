import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../videoTheme/TextContrast/TextContrast";
import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RECOGNITION_CUES } from "./getRecognitionSchedule";

/** The colors of a card's edge and of the words on the stage beside it. */
type AnswerPaint = { line: string; words: string };

/** The contrast from which WCAG 2 calls text readable. */
const READABLE = 4.5;

/** The opaque color part of the way from one color to another. */
function _getColorBetween({
  from,
  to,
  share,
}: Readonly<{ from: string; to: string; share: number }>): string {
  if (share <= 0 || share >= 1) {
    return share <= 0 ? from : to;
  }
  const [start, end] = [toRgba(from), toRgba(to)];
  const channels = (["r", "g", "b"] as const).map((channel) => {
    return Math.round((1 - share) * start[channel] + share * end[channel])
      .toString(16)
      .padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

/** The accent, or the usual color of words where it cannot be read. */
function _getAccentInk({
  accent,
  ground,
  usual,
}: Readonly<{ accent: string; ground: string; usual: string }>): string {
  const isReadable =
    toRgba(accent).a === 1 &&
    TextContrast.getContrastRatioFromColors({
      foreground: accent,
      background: ground,
    }) >= READABLE;
  return isReadable ? accent : usual;
}

/**
 * The paint of something that takes the accent on a cue: the chosen work when
 * it is touched, and the maker's name when the credit reaches them. Without a
 * cue it keeps its resting colors.
 */
export function useAnswerPaint({
  frame,
  accent,
  answer,
}: Readonly<{
  frame: number;
  accent: string;
  answer: "answer" | "credit" | undefined;
}>): AnswerPaint {
  const { color, text } = GraphicThemeHooks.useGraphicTokens();
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const usual = text.graphic.data.color;
  const share = answer
    ? getCueProgress({
        frame,
        cue: RECOGNITION_CUES[answer].cue,
        frames: reveal.duration,
        last: RECOGNITION_CUES[answer].last,
        easing: reveal.easing,
      })
    : 0;
  const accentInk = _getAccentInk({ accent, ground: color.ground, usual });
  return {
    line: _getColorBetween({ from: quiet, to: accent, share }),
    words: _getColorBetween({ from: usual, to: accentInk, share }),
  };
}
