import {
  getRoomyLabelSlot,
  type LabelRoom,
} from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";

/** A type size with the lines a bubble has room for at that size. */
export type SpeechSize = Pick<LabelRoom, "fontSize" | "maxLines">;

/** A line distance every bubble has room for. */
const LEAST_LINE_HEIGHT = 1.3;

/**
 * The largest size a line of speech fits its bubble at. Falls back to the
 * smallest, whose own check then names what is wrong with a text that fits
 * none, for example a character the font lacks. Read by `SpeechBubbleText`.
 */
export function getFirstFittingSpeechSize({
  sizes,
  role,
  room,
}: Readonly<{
  /** The largest first. */
  sizes: readonly [SpeechSize, ...SpeechSize[]];
  role: ResolvedTypeStyle;
  room: Omit<LabelRoom, keyof SpeechSize>;
}>): SpeechSize {
  return (
    sizes.find((size) => {
      // Where a text breaks does not depend on the distance of its lines.
      const slot = getRoomyLabelSlot({
        ...room,
        ...size,
        role: { ...role, lineHeight: LEAST_LINE_HEIGHT },
        item: "private-case-conversation",
      });
      return getTextFitInsideOwnBounds(slot).ok;
    }) ?? sizes[sizes.length - 1]
  );
}
