import { WORD_MASKS } from "./WordReveal.constants";
import type { WordRevealInput } from "../../presets/WordReveal/WordReveal.schema";
import type { PositionedWord } from "./WordReveal.types";

/** Supplies WordReveal with frame-specific rendering geometry or progress. */
export function getPositionedWordsFromInput(
  input: Readonly<WordRevealInput>,
): PositionedWord[] {
  return input.words.map((word, index) => {
    return {
      ...word,
      ...WORD_MASKS[index],
    };
  });
}
