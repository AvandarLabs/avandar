import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { GROUPING_INPUTS, groupingStage } from "./groupingStage";

const { draw, getTheme, paintThemes } = groupingStage;

(["default", "minimum", "dense", "changed", "holedGrid"] as const).forEach(
  (name) => {
    test(`no words run into words, borders or the edge in any theme: ${name}`, () => {
      paintThemes.forEach((themeName) => {
        [12, 80, 94, 120].forEach((frame) => {
          const input = GROUPING_INPUTS[name];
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
    [12, 55, 88, 165].forEach((frame) => {
      const input = GROUPING_INPUTS.default;
      const markup = draw({ frame, input, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("the first table is never stronger than the one that counts now", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const ink = getPaintedInkFromMarkup(
      draw({ frame: 120, input: GROUPING_INPUTS.default, themeName }),
    );
    const getStrongest = (table: string): number => {
      const contrasts = ink.flatMap(({ data, color, opacity }) => {
        return data["data-table"] === table &&
          data["data-footprint-cells"] !== undefined
          ? [getPaintedContrast({ fill: color, opacity, ground })]
          : [];
      });
      assert.ok(contrasts.length > 0, themeName);
      return Math.max(...contrasts);
    };
    assert.ok(getStrongest("0") < getStrongest("1"), themeName);
  });
});
