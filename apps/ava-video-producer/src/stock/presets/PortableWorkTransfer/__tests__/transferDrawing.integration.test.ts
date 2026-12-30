/** The transfer draws from its frame and theme alone. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SentinelVideoTheme } from "../../../../../tests/helpers/SentinelVideoTheme/SentinelVideoTheme";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeScope } from "../../../../videoTheme/VideoThemeScope/VideoThemeScope";
import { getHandDrawnInkFromMarkup } from "../../../primitives/SteadyShape/__tests__/getHandDrawnInkFromMarkup";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { mountSessionInDom } from "../../VaccinationSessionBalance/__tests__/VaccinationSessionBalance.test/mountSessionInDom";
import { PortableWorkTransfer } from "../PortableWorkTransfer";
import { INPUTS, makeTransferElement, THEME_SOURCES } from "./transferStage";
import type { VideoThemePatch } from "../../../../videoTheme/videoTheme.types";

/** Forward, backward and scattered seeks across every step. */
const SEEKS = [
  12, 32, 40, 48.5, 60, 75, 80, 85, 96.25, 108, 114, 118, 124, 130, 144, 146,
  150, 167, 145, 123, 110, 84, 76, 50, 31, 0, 134, 79, 179, 100,
];

["rough-lines", "wildest-lines"].forEach((themeName) => {
  test(`every hand-drawn line keeps to its place on the canvas under ${themeName}`, () => {
    (["default", "dense", "dense-awaiting"] as const).forEach((name) => {
      [0, 50, 75, 80, 97, 113, 118, 134, 150].forEach((frame) => {
        const markup = renderToStaticMarkup(
          makeTransferElement({ frame, input: INPUTS[name], themeName }),
        );
        const lines = getHandDrawnInkFromMarkup(markup);
        assert.ok(lines.length > 10, "the theme draws by hand");
        lines.forEach(({ left, top, right, bottom }) => {
          const label = `${name} f${frame}: ${left} ${top} ${right} ${bottom}`;
          assert.ok(left >= 0 && right <= 960, label);
          // The tabletops' feet end lowest, at 564, before the line's own ink.
          assert.ok(top >= 150 && bottom <= 571, label);
        });
      });
    });
  });
});

test("the theme's type scale leaves every text at its own size", () => {
  const { classic } = THEME_SOURCES;
  const fontSizes = Object.fromEntries(
    ["12", "14", "16", "18", "20"].map((step) => {
      return [step, "96px"];
    }),
  );
  const draw = (patches: VideoThemePatch[]) => {
    return renderToStaticMarkup(
      createElement(VideoThemeProvider, {
        source: getScopedVideoThemeSource({
          outer: classic,
          inner: { patches },
        }),
        element: "none",
        children: createElement(PortableWorkTransfer, {
          frame: 150,
          input: INPUTS.default,
          accent: "#51a7ff",
          id: "transfer",
        }),
      }),
    );
  };
  assert.equal(draw([{ fontSizes }]), draw([]));
});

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
