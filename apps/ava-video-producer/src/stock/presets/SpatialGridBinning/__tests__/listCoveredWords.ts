import {
  getWordsFromMarkup,
  type Word,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getTokensFromMarkup, type Token } from "./gridStage";

/** A token with half of its outline. */
export function getTokenRadius(markup: string): number {
  const [tag] = markup.match(/<circle [^>]*data-count-token="[^>]*>/)!;
  const read = (name: string): number => {
    return Number(tag.match(new RegExp(` ${name}="([^"]*)"`))![1]);
  };
  return read("r") + read("stroke-width") / 2;
}

function _getGap({ word, token }: Readonly<{ word: Word; token: Token }>) {
  return Math.hypot(
    Math.max(0, word.left - token.x, token.x - word.right),
    Math.max(0, word.top - token.y, token.y - word.bottom),
  );
}

/** Words a token touches that are not the number in it. */
export function listCoveredWords(markup: string): string[] {
  const tokens = getTokensFromMarkup(markup);
  const radius = tokens.length > 0 ? getTokenRadius(markup) : 0;
  return getWordsFromMarkup(markup).flatMap((word) => {
    const [x, y] = [(word.left + word.right) / 2, (word.top + word.bottom) / 2];
    const near = tokens.filter((token) => {
      return _getGap({ word, token }) < radius;
    });
    const isOwn = near.some((token) => {
      return Math.abs(token.x - x) < 3 && Math.abs(token.y - y) < 3;
    });
    return near.length === 0 || isOwn ? [] : [word.label];
  });
}
