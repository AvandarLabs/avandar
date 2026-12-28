import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";

/** A text of one frame and how much of it is there, from 0 to 1. */
export type WordOpacity = { label: string; opacity: number };

function _getOpacityFromTag(tag: string): number {
  return Number(SvgFrames.getSvgAttributes(tag).opacity ?? 1);
}

/** The product of the opacities of all groups that are still open. */
function _getOpacityFromOpenGroups(before: string): number {
  return [...before.matchAll(/<(\/?)[\w:]+[^>]*?(\/?)>/g)]
    .reduce<number[]>((open, [tag, closing, selfClosing]) => {
      if (closing) {
        return open.slice(0, -1);
      }
      return selfClosing ? open : [...open, _getOpacityFromTag(tag)];
    }, [])
    .reduce((product, opacity) => {
      return product * opacity;
    }, 1);
}

/**
 * Every text of a frame with the product of its own and all surrounding
 * opacities. Use it to check that words can be read on the frame they come on.
 */
export function listWordOpacities(markup: string): WordOpacity[] {
  return [...markup.matchAll(/(<text\b[^>]*>)(.*?)<\/text>/g)].map(
    ({ index, 1: tag, 2: content }) => {
      const around = _getOpacityFromOpenGroups(markup.slice(0, index));
      return {
        label: content.replace(/<[^>]*>/g, ""),
        opacity: around * _getOpacityFromTag(tag),
      };
    },
  );
}
