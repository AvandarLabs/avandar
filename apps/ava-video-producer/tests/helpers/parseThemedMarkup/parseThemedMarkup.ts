import { JSDOM } from "jsdom";

/** Where a parsed theme wrapper keeps the text of its style. */
export const THEME_STYLE_ATTRIBUTE = "data-theme-style";

/** One parser for every frame, because each JSDOM window keeps its memory. */
const PARSER = new new JSDOM().window.DOMParser();
const THEME_WRAPPER_STYLE = / style="(?=display:contents;--video-)/g;

/**
 * Parses drawn markup. A theme wrapper carries every variable of its theme in
 * one inline style, and jsdom takes time that grows with the square of their
 * number to read it. The wrapper keeps that text under
 * {@link THEME_STYLE_ATTRIBUTE} instead, so two drawings still differ when
 * their themes do.
 */
export function parseThemedMarkup(markup: string): Document {
  return PARSER.parseFromString(
    markup.replace(THEME_WRAPPER_STYLE, ` ${THEME_STYLE_ATTRIBUTE}="`),
    "text/html",
  );
}
