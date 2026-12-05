import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { FitText } from "../primitives/FitText/FitText";
import { getNetworkFamilySource } from "./networkFamilySlots.fixtures";

test("a generic fitted primitive annotates only an explicitly supplied slot identity", () => {
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: getNetworkFamilySource(),
      element: "none",
      children: createElement(FitText, {
        text: "Route",
        fontSize: 12,
        width: 200,
        maxLines: 1,
        x: 0,
        y: 20,
      }),
    }),
  );
  assert.doesNotMatch(markup, /data-text-slot=/);
});
