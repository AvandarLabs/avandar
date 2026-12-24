/** How things look: readable numbers, and lines that follow the theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { toRgba } from "@mantine/core";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getDistance,
  isInside,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { INPUTS } from "./cargoInputs";
import {
  draw,
  getFrames,
  getInkByData,
  getNumberBoxes,
  getTheme,
  readFrame,
  themeNames,
} from "./cargoStage";

function _getArea({ left, right, top, bottom }: Readonly<Box>): number {
  return (right - left) * (bottom - top);
}

/** The least contrast of a number on its parcel. */
const READABLE = 4.5;

themeNames.forEach((themeName) => {
  test(`a parcel hides what it passes, and its number stands out: ${themeName}`, () => {
    const input = INPUTS["full load"];
    // In front of the carriers, on the cart and on a deck.
    [48, 100, 150].forEach((frame) => {
      const drawn = readFrame({ frame, themeName, input });
      const numbers = drawn.texts.filter(({ label, top }) => {
        return /^\d$/.test(label) && top < 420;
      });
      assert.equal(numbers.length, input.parcels.length);
      drawn.parcels.forEach(({ id }, index) => {
        const own = getInkByData({
          ink: drawn.ink,
          name: "data-parcel",
          value: id,
        });
        const face = own.reduce((largest, part) => {
          return _getArea(part) > _getArea(largest) ? part : largest;
        });
        assert.equal(toRgba(face.color).a, 1, `${id} lets something through`);
        assert.equal(face.opacity, 1, `${id} lets something through`);
        const { fill } = numbers[index].attributes;
        const contrast = getPaintedContrast({
          fill,
          opacity: 1,
          ground: face.color,
        });
        assert.ok(contrast >= READABLE, `${contrast} of ${id} on f${frame}`);
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`a number stays off the symbol next to it: ${themeName}`, () => {
    const drawn = readFrame({
      frame: 150,
      themeName,
      input: INPUTS["full load"],
    });
    getNumberBoxes(drawn).forEach((number, index) => {
      const { id, box } = drawn.parcels[index];
      const symbol = getInkByData({
        ink: drawn.ink,
        name: "data-symbol",
      }).filter(({ data }) => {
        return data["data-parcel"] === id;
      });
      assert.ok(symbol.length > 0, `${id} has no symbol`);
      assert.ok(isInside(number, box), `the number of ${id} leaves it`);
      symbol.forEach((part) => {
        assert.ok(isInside(part, box), `the symbol of ${id} leaves it`);
        assert.ok(getDistance(part, number) >= 0.5, `the number of ${id}`);
      });
    });
  });
});

test("the mark takes the accent when the last carrier stops there", () => {
  const { accent, inactive } = getTheme("classic").semantic.color;
  const getMarkColor = (frame: number): string => {
    const { ink } = readFrame({ frame, input: INPUTS.default });
    return getInkByData({ ink, name: "data-stop-mark" })[0].color;
  };
  assert.equal(getMarkColor(139), inactive);
  [140, 150, 167].forEach((frame) => {
    assert.equal(getMarkColor(frame), accent, `f${frame}`);
  });
});

test("each carrier has a shape of its own", () => {
  const shapes = ["boat-truck", "boat-cargo-bike"].flatMap((route) => {
    const input = INPUTS[`${route} by handcart, 1`];
    const markup = draw({ frame: 24, input });
    return input.carriers.map(({ mode }) => {
      const group = markup.split(`data-mode="${mode}"`)[1];
      return [mode, group.match(/ d="([^"]*)"/)![1]] as const;
    });
  });
  const byMode = new Map(shapes);
  assert.equal(byMode.size, 3);
  assert.equal(new Set(byMode.values()).size, 3);
});

test("every line, color and size comes from the theme", () => {
  assertFollowsSentinelTheme({
    request: {
      preset: "aid-cargo-mode-handoff",
      schemaVersion: 1,
      input: INPUTS["full load"],
    },
    frames: [24, 38, 48, 73, 88, 100, 129, 150],
    marks: [
      'data-mechanism="hoist"',
      'data-mechanism="handcart"',
      "data-cart-wheel",
      'data-stop-mark="ahead"',
      'data-stop-mark="reached"',
    ],
  });
});

themeNames
  .filter((themeName) => {
    return themeName.startsWith("tempo-");
  })
  .forEach((themeName) => {
    test(`every frame is drawn with numbers: ${themeName}`, () => {
      ["full load", "changed"].forEach((name) => {
        getFrames({ from: 0, to: 179 }).forEach((frame) => {
          const markup = draw({ frame, themeName, input: INPUTS[name] });
          assert.doesNotMatch(markup, /NaN|Infinity|undefined/, `f${frame}`);
        });
      });
    });
  });

test("a theme's type steps are followed as far as there is room", () => {
  const input = INPUTS.default;
  const getSize = (
    options: Readonly<{ themeName: string; label: string }>,
  ): number => {
    const { themeName, label } = options;
    const { texts } = readFrame({ frame: 150, themeName, input });
    const text = texts.find(propEq("label", label));
    assert.ok(text, `${label} is not on screen`);
    return Number(text.attributes["font-size"]);
  };
  const { scenarioCaption, receivingLabel, carriers, parcels } = input;
  const small = [receivingLabel, carriers[0].handoffLabel, parcels[0].label];
  assert.equal(getSize({ themeName: "classic", label: scenarioCaption }), 16);
  assert.equal(
    getSize({ themeName: "font-step-md-at-36", label: scenarioCaption }),
    32,
  );
  small.forEach((label) => {
    assert.equal(getSize({ themeName: "classic", label }), 14, label);
    assert.ok(getSize({ themeName: "font-step-xs-at-36", label }) > 14, label);
  });
});
