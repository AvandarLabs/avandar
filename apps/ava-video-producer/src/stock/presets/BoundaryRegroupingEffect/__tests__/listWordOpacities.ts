import { cacheByMarkup } from "../../../../../tests/helpers/cacheByMarkup/cacheByMarkup";
import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";

/** A text of one frame and how much of it is there, from 0 to 1. */
export type WordOpacity = { label: string; opacity: number };

function _getOpacityFromTag(tag: string): number {
  return Number(SvgFrames.getSvgAttributes(tag).opacity ?? 1);
}

type Walk = {
  /** The opacity inside each group that is still open, the innermost last. */
  open: number[];
  words: WordOpacity[];
};

/** Steps over one tag, or one text with everything in it. */
function _walkOn(
  { open, words }: Walk,
  [part, closing, , selfClosing]: RegExpMatchArray,
): Walk {
  const around = open[open.length - 1];
  const text = part.match(/^(<text\b[^>]*>)(.*?)<\/text>$/);
  if (text) {
    const [, tag, content] = text;
    words.push({
      label: content.replace(/<[^>]*>/g, ""),
      opacity: around * _getOpacityFromTag(tag),
    });
  } else if (closing) {
    open.pop();
  } else if (!selfClosing) {
    open.push(around * _getOpacityFromTag(part));
  }
  return { open, words };
}

/**
 * Every text of a frame with the product of its own and all surrounding
 * opacities. Use it to check that words can be read on the frame they come on.
 */
export const listWordOpacities = cacheByMarkup((markup): WordOpacity[] => {
  const parts = markup.matchAll(
    /<text\b[^>]*>.*?<\/text>|<(\/?)([\w:]+)[^>]*?(\/?)>/g,
  );
  return [...parts].reduce<Walk>(_walkOn, { open: [1], words: [] }).words;
});
