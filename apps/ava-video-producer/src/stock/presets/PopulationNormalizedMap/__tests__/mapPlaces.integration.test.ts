import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { MAP_INPUTS, mapStage } from "./mapStage";

const { draw, getTheme, paintThemes } = mapStage;

(["default", "minimum", "dense", "changed", "base1000"] as const).forEach(
  (name) => {
    test(`no words run into words, lines or the edge in any theme: ${name}`, () => {
      paintThemes.forEach((themeName) => {
        [37, 74, 120].forEach((frame) => {
          const input = MAP_INPUTS[name];
          const markup = draw({ frame, input, themeName });
          const where = `${name} ${themeName} f${frame}`;
          assert.deepEqual(listWordClashes({ markup }), [], where);
        });
      });
    });
  },
);

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [37, 74, 90, 165].forEach((frame) => {
      const markup = draw({ frame, input: MAP_INPUTS.default, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("numbers follow the theme's type scale as far as they have room", () => {
  const getSizes = (themeName: string) => {
    const { texts } = getDrawnStockPaintFromMarkup(
      draw({ frame: 150, input: MAP_INPUTS.default, themeName }),
    );
    return ["40", "30"].map((label) => {
      return texts.find(propEq("label", label))?.fontSize;
    });
  };
  assert.deepEqual(getSizes("classic"), [18, 18]);
  getSizes("classic-type-40-spaced-0").forEach((size) => {
    assert.ok(size && size > 18, `${size}`);
  });
});
