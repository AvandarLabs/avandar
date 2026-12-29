import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { LOCATION_INPUTS, locationStage } from "./locationStage";

const { draw, getTheme, paintThemes } = locationStage;

(
  ["default", "minimum", "dense", "changed", "touching", "hollow"] as const
).forEach((name) => {
  test(`no words run into words, lines or the edge in any theme: ${name}`, () => {
    paintThemes.forEach((themeName) => {
      [14, 73, 120].forEach((frame) => {
        const input = LOCATION_INPUTS[name];
        const markup = draw({ frame, input, themeName });
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(listWordClashes({ markup }), [], where);
      });
    });
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [14, 60, 90, 165].forEach((frame) => {
      const input = LOCATION_INPUTS.default;
      const markup = draw({ frame, input, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});

test("the other circles are never stronger than the chosen one", () => {
  INK_THEMES.forEach((themeName) => {
    const input = LOCATION_INPUTS.default;
    const ink = getPaintedInkFromMarkup(draw({ frame: 120, input, themeName }));
    const getStrongest = (id: string) => {
      const opacities = ink.flatMap(({ data, opacity }) => {
        return data["data-footprint"] === id ? [opacity] : [];
      });
      assert.ok(opacities.length > 0, themeName);
      return Math.max(...opacities);
    };
    assert.ok(getStrongest("a") < getStrongest("b"), themeName);
  });
});

test("the largest circle and its marks stay on the map", () => {
  const { dense } = LOCATION_INPUTS;
  const input = {
    ...dense,
    locations: dense.locations.map((location, index) => {
      return { ...location, x: index % 2 ? 15 : 85, y: 15, radius: 15 };
    }),
  };
  paintThemes.forEach((themeName) => {
    [60, 73, 120].forEach((frame) => {
      const ink = getPaintedInkFromMarkup(draw({ frame, input, themeName }));
      ink.forEach(({ data, left, right, top, bottom }) => {
        if (data["data-footprint"] !== undefined) {
          const where = `${themeName} f${frame} ${left} ${top}`;
          assert.ok(left >= 44 && right <= 416 && top >= 134, where);
          assert.ok(bottom <= 506, where);
        }
      });
    });
  });
});
