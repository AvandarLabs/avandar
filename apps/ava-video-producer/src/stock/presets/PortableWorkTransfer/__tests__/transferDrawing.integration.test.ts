/** The transfer draws from its frame and theme alone. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SentinelVideoTheme } from "../../../../../tests/helpers/SentinelVideoTheme/SentinelVideoTheme";
import { VideoThemeScope } from "../../../../videoTheme/VideoThemeScope/VideoThemeScope";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { mountSessionInDom } from "../../VaccinationSessionBalance/__tests__/VaccinationSessionBalance.test/mountSessionInDom";
import { INPUTS, makeTransferElement } from "./transferStage";

/** Forward, backward and scattered seeks across every step. */
const SEEKS = [
  12, 32, 40, 48.5, 60, 75, 80, 85, 96.25, 108, 114, 118, 124, 130, 144, 146,
  150, 167, 145, 123, 110, 84, 76, 50, 31, 0, 134, 79, 179, 100,
];

test("one mounted transfer seeks to the same picture as a fresh drawing", async (context) => {
  const mounted = mountSessionInDom(context);
  const visits = ["classic", "slow-tempo", "figtree-studio"].flatMap(
    (themeName) => {
      return (["default", "dense", "awaiting"] as const).flatMap((name) => {
        return SEEKS.map((frame) => {
          return { themeName, name, frame };
        });
      });
    },
  );
  await visits.reduce(async (previous, { themeName, name, frame }) => {
    await previous;
    const element = makeTransferElement({
      frame,
      input: INPUTS[name],
      themeName,
    });
    assert.equal(
      await mounted.draw(element),
      await mounted.drawFresh(element),
      `${name} f${frame} under ${themeName}`,
    );
  }, Promise.resolve());
});

test("no step of the transfer draws a value the theme does not set", () => {
  (["default", "awaiting"] as const).forEach((name) => {
    assert.deepEqual(
      SentinelVideoTheme.findClassicValuesAcrossFrames({
        frames: [40, 47, 62, 80, 100, 118, 130, 146],
        render: (frame) => {
          return renderToStaticMarkup(
            createElement(VideoThemeScope, {
              patches: [SentinelVideoTheme.SENTINEL_THEME],
              children: createElement(StockGraphic, {
                preset: "portable-work-transfer",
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
