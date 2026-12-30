import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  TokenUsage,
  VideoTokenUsageContext,
} from "../../../../videoTheme/TokenUsage/TokenUsage";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { StreetShadeInstallation } from "../StreetShadeInstallation";
import { inputSchema, type Input } from "../StreetShadeInstallation.schema";
import { SHADE_INPUTS } from "./shadeStage";

/** A color for each installation, by its slot in the theme's palette. */
const PALETTE = { 1: "#a10000", 3: "#a20000", 2: "#a30000", 9: "#a40000" };
/** The same colors in the order of the installations. */
const COLORS = ["#a10000", "#a20000", "#a30000", "#a40000"];

const { draw, makeElement } = makePresetStage<Input>({
  presetId: "street-shade-installation",
  Preset: StreetShadeInstallation,
  inputSchema,
  themes: [
    makeClassicTheme({
      name: "own-palette",
      semantic: { color: { categorical: PALETTE } },
    }),
  ],
});

/** The fill of each rectangle that carries a data attribute, in order. */
function _getFills({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): string[] {
  const rectangles = markup.matchAll(
    new RegExp(`<rect ${name}="\\d"[^>]* fill="([^"]*)"`, "g"),
  );
  return [...rectangles].map(([, fill]) => {
    return fill;
  });
}

["data-footprint", "data-installation-key"].forEach((name) => {
  test(`four installations take their own colors of the theme: ${name}`, () => {
    const input = SHADE_INPUTS.dense;
    const markup = draw({ frame: 150, input, themeName: "own-palette" });
    assert.deepEqual(_getFills({ markup, name }), COLORS);
  });
});

test("two installations report the theme colors of all four", () => {
  const usage = TokenUsage.makeCollector();
  renderToStaticMarkup(
    createElement(
      VideoTokenUsageContext.Provider,
      { value: usage.report },
      createElement(
        "svg",
        {},
        makeElement({ frame: 150, input: SHADE_INPUTS.default }),
      ),
    ),
  );
  assert.deepEqual(
    usage.getPaths().filter((tokenPath) => {
      return tokenPath.startsWith("color.categorical.");
    }),
    [1, 2, 3, 9].map((slot) => {
      return `color.categorical.${slot}`;
    }),
  );
});
