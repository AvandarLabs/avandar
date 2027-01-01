import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BUILT_IN_VIDEO_THEMES } from "../../../src/videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeProvider } from "../../../src/videoTheme/VideoThemeProvider/VideoThemeProvider";
import { parseThemedMarkup, THEME_STYLE_ATTRIBUTE } from "./parseThemedMarkup";

test("the wrapper of a drawn theme keeps its variables as plain text", () => {
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: { library: BUILT_IN_VIDEO_THEMES, themeId: "classic" },
      children: createElement("p", { style: { opacity: 0.5 } }, "Words"),
    }),
  );
  const [wrapper] = Array.from(parseThemedMarkup(markup).body.children);
  assert.equal(wrapper.hasAttribute("style"), false);
  assert.match(
    wrapper.getAttribute(THEME_STYLE_ATTRIBUTE)!,
    /^display:contents;--video-.+;--video-/,
  );
  assert.equal(wrapper.querySelector("p")!.style.opacity, "0.5");
});

test("two drawings differ when only a variable of their themes does", () => {
  const [first, second] = ["#111111", "#222222"].map((color) => {
    return parseThemedMarkup(
      `<div style="display:contents;--video-color-text:${color}">Words</div>`,
    ).body.innerHTML;
  });
  assert.notEqual(first, second);
});

test("an element that only hides its box keeps its style", () => {
  const { body } = parseThemedMarkup(
    '<div style="display:contents;color:red">Words</div>',
  );
  assert.equal((body.firstElementChild as HTMLElement).style.color, "red");
});
