/** No step of the cycle draws a value that the theme does not set. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SentinelVideoTheme } from "../../../../../tests/helpers/SentinelVideoTheme/SentinelVideoTheme";
import { VideoThemeScope } from "../../../../videoTheme/VideoThemeScope/VideoThemeScope";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { INPUTS } from "./batteryStage";

test("no step of the cycle draws a value the theme does not set", () => {
  (["default", "changed-vertical"] as const).forEach((name) => {
    assert.deepEqual(
      SentinelVideoTheme.findClassicValuesAcrossFrames({
        frames: [20, 36, 50, 64, 72, 78, 82, 90, 104, 112, 113, 150],
        render: (frame) => {
          return renderToStaticMarkup(
            createElement(VideoThemeScope, {
              patches: [SentinelVideoTheme.SENTINEL_THEME],
              children: createElement(StockGraphic, {
                preset: "battery-dispatch-balance",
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
