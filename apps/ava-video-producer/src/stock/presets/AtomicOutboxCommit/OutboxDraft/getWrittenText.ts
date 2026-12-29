import { prop } from "@avandar/utils";

const GRAPHEMES: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});

/** A text as far as it is written, never with half a letter. */
export function getWrittenText({
  text,
  writing,
}: Readonly<{
  text: string;
  /** How far the writing is, from 0 to 1. */
  writing: number;
}>): {
  written: string;
  /** Every state in which the text is seen, up to the whole of it. */
  prefixes: string[];
} {
  const letters = Array.from(GRAPHEMES.segment(text), prop("segment"));
  return {
    written: letters.slice(0, Math.ceil(writing * letters.length)).join(""),
    prefixes: letters.map((_letter, index) => {
      return letters.slice(0, index + 1).join("");
    }),
  };
}
