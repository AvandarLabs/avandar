/** How the chart comes in with the loop fade that every graphic shares. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { makeVideoThemeSourceFromStockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { VideoThemeProvider } from "../../../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import { makeClassicTheme } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  BUILT_IN_THEMES,
  draw,
  getFrames,
  getTheme,
  INPUTS,
  themeNames,
} from "./chartStage";
import { CHART_THEMES } from "./chartThemes";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import type { Input } from "../ChartFocusEdit.schema";

const READABLE = 4.5;
const input: Input = INPUTS["long-rows"];
const { categories, headings, unitLabel } = input;

/** A dissolve that hardly shows on its first frames. */
const FLAT_DISSOLVE = makeClassicTheme({
  name: "flat-dissolve",
  semantic: { motion: { dissolve: { easing: [0.25, 0, 0.75, 0] } } },
});

/** Every text of one frame with its strength in the finished graphic. */
function _readTexts({
  frame,
  extreme,
}: Readonly<{ frame: number; extreme: StockThemeExtreme }>) {
  const markup = renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source: makeVideoThemeSourceFromStockThemeExtreme({
        extreme,
        presetId: "chart-focus-edit",
      }),
      element: "none",
      children: createElement(StockGraphic, {
        preset: "chart-focus-edit",
        schemaVersion: 1,
        input,
        frame,
        width: 960,
        height: 600,
      }),
    }),
  );
  return getDrawnStockPaintFromMarkup(markup).texts.map(
    ({ label, lines, attributes }) => {
      const { opacity } = lines[0];
      return { label, opacity, fill: attributes.fill ?? "#000000" };
    },
  );
}

/** A theme that ships, as an extreme without a patch. */
function _makeShipped(themeId: string): StockThemeExtreme {
  return { name: themeId, themeId, patches: [] };
}

BUILT_IN_THEMES.forEach((themeName) => {
  test(`rows fade in with the title and are complete at f12 under ${themeName}`, () => {
    const extreme = _makeShipped(themeName);
    const strengths = getFrames({ from: 1, to: 12, step: 0.5 }).map((frame) => {
      const texts = _readTexts({ frame, extreme });
      const [title, ...others] = texts.map(prop("opacity"));
      // The title, the heading, both ends of the scale, the unit and the rows.
      assert.equal(others.length, 4 + 2 * categories.length, `f${frame}`);
      others.forEach((opacity) => {
        assert.equal(opacity, title, `f${frame}`);
      });
      return title;
    });
    assert.ok(strengths[0] > 0 && strengths[0] < 0.5, `f1: ${strengths[0]}`);
    strengths.slice(1).forEach((strength, index) => {
      assert.ok(strength > strengths[index], `f${1 + (index + 1) / 2}`);
    });
    assert.equal(strengths[strengths.length - 1], 1);
  });
});

test("nothing but the shared fade changes the chart before f46", () => {
  themeNames.forEach((themeName) => {
    const settled = draw({ frame: 45, input, themeName });
    [0, 1, 6, 11.75, 12, 30].forEach((frame) => {
      assert.equal(draw({ frame, input, themeName }), settled, themeName);
    });
  });
});

[
  ...BUILT_IN_THEMES.map(_makeShipped),
  ...CHART_THEMES.filter(({ name }) => {
    return ["light-ground", "flat-reveal"].includes(name);
  }),
  FLAT_DISSOLVE,
].forEach((extreme) => {
  test(`names and numbers are readable when the fade ends under ${extreme.name}`, () => {
    const { ground } =
      extreme === FLAT_DISSOLVE
        ? getTheme("classic").semantic.color
        : getTheme(extreme.name).semantic.color;
    [12, 20, 45].forEach((frame) => {
      const rows = _readTexts({ frame, extreme }).filter(({ label }) => {
        return ![headings.title, headings.before, unitLabel].includes(label);
      });
      // Muted ends of the scale stand among the numbers of the rows.
      assert.equal(rows.length, 2 + 2 * categories.length);
      const strong = rows.filter(({ opacity, fill }) => {
        return getPaintedContrast({ fill, opacity, ground }) >= READABLE;
      });
      assert.ok(strong.length >= 2 * categories.length, `f${frame}`);
    });
  });
});
