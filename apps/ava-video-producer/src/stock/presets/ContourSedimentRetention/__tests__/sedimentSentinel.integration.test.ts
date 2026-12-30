/** No step of the clip draws a value that the theme does not set. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SentinelVideoTheme } from "../../../../../tests/helpers/SentinelVideoTheme/SentinelVideoTheme";
import { VideoThemeScope } from "../../../../videoTheme/VideoThemeScope/VideoThemeScope";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { INPUTS } from "./sedimentStage";

test("no step of the clip draws a value the theme does not set", () => {
  ["default", "stone-bund-0-true"].forEach((name) => {
    assert.deepEqual(
      SentinelVideoTheme.findClassicValuesAcrossFrames({
        frames: [14, 58, 78, 97, 112],
        render: (frame) => {
          return renderToStaticMarkup(
            createElement(VideoThemeScope, {
              patches: [SentinelVideoTheme.SENTINEL_THEME],
              children: createElement(StockGraphic, {
                preset: "contour-sediment-retention",
                input: INPUTS[name],
                frame,
              }),
            }),
          );
        },
      }),
      [],
      name,
    );
  });
});
