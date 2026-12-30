/** No step of the count draws a value that the theme does not set. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SentinelVideoTheme } from "../../../../../tests/helpers/SentinelVideoTheme/SentinelVideoTheme";
import { VideoThemeScope } from "../../../../videoTheme/VideoThemeScope/VideoThemeScope";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { INPUTS } from "./ballotStage";

test("no step of the count draws a value the theme does not set", () => {
  (["default", "changed"] as const).forEach((name) => {
    assert.deepEqual(
      SentinelVideoTheme.findClassicValuesAcrossFrames({
        frames: [20, 26, 37, 44, 50, 62, 80, 90, 104, 115, 124, 130, 146],
        render: (frame) => {
          return renderToStaticMarkup(
            createElement(VideoThemeScope, {
              patches: [SentinelVideoTheme.SENTINEL_THEME],
              children: createElement(StockGraphic, {
                preset: "resident-budget-ballots",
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
