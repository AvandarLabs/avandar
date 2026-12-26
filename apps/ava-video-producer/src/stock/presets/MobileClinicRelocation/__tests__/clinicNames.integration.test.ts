/** Whose name is whose: each site's name belongs to its own pin. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  getDistance,
  getUnion,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { assertSitesAreNamed, assertWordsStandFree } from "./clinicClearance";
import {
  INPUTS,
  LEVEL_ROUTES,
  makeInputWithSites,
  makeInputWithWideNames,
  ROUTES,
  WIDE_LETTERS,
} from "./clinicInputs";
import {
  BUILT_IN_THEMES,
  getInkByData,
  getWordsBox,
  readFrame,
} from "./clinicStage";
import type { Scene } from "./clinicClearance";

/** How much nearer a name stands to its own pin than to the other one. */
const LEAST_MARGIN = 8;

const NAMED_THEMES = [
  ...BUILT_IN_THEMES,
  "tracking-0.4",
  "tracked-studio",
  "larger-steps",
  "largest-steps",
];

/** Each name is plainly nearer to its own pin, and apart from the other. */
function _assertNamesTellPins({ drawn, input, name }: Readonly<Scene>): void {
  const pins = input.sites.map(({ id: value }) => {
    const { ink } = drawn;
    return getUnion(getInkByData({ ink, name: "data-site-id", value }))!;
  });
  const names = input.sites.map(({ label }) => {
    return getWordsBox({ drawn, label });
  });
  names.forEach((words, index) => {
    const own = getDistance(words, pins[index]);
    const other = getDistance(words, pins[1 - index]);
    const found = `${name}: ${other - own} nearer to its own pin`;
    assert.ok(other - own >= LEAST_MARGIN, found);
  });
  const gap = getDistance(names[0], names[1]);
  assert.ok(gap >= LEAST_MARGIN, `${name}: ${gap} between both names`);
}

NAMED_THEMES.forEach((themeName) => {
  WIDE_LETTERS.forEach((letter) => {
    test(`the widest names stay with their pins: ${themeName} ${letter}`, () => {
      LEVEL_ROUTES.forEach((route) => {
        const input = makeInputWithWideNames({ route, letter });
        [41, 150].forEach((frame) => {
          const drawn = readFrame({ frame, input, themeName });
          const name = `${themeName} ${JSON.stringify(route)} f${frame}`;
          _assertNamesTellPins({ drawn, input, name });
          assertSitesAreNamed({ drawn, input, name });
          assertWordsStandFree({ drawn, input, name });
        });
      });
    });
  });
});

/** Themes whose type steps make the names larger. */
const LARGER_THEMES = [
  "larger-steps",
  "largest-steps",
  "font-step-3xs-at-36",
  "font-step-3xs-at-96",
];

[...BUILT_IN_THEMES, ...LARGER_THEMES].forEach((themeName) => {
  test(`ordinary names stay with their pins on any road: ${themeName}`, () => {
    ROUTES.forEach((route) => {
      const input = makeInputWithSites(route);
      const drawn = readFrame({ frame: 150, input, themeName });
      const name = `${themeName} ${JSON.stringify(route)}`;
      _assertNamesTellPins({ drawn, input, name });
      assertSitesAreNamed({ drawn, input, name });
      assertWordsStandFree({ drawn, input, name });
    });
  });
});

LARGER_THEMES.forEach((themeName) => {
  test(`larger names stand no closer to the clinic: ${themeName}`, () => {
    const input = INPUTS.default;
    const [usual, larger] = ["classic", themeName].map((name) => {
      const drawn = readFrame({ frame: 150, input, themeName: name });
      return input.sites.map(({ id, label }) => {
        const pin = { ink: drawn.ink, name: "data-site-id", value: id };
        const words = getWordsBox({ drawn, label });
        return getDistance(words, getUnion(getInkByData(pin))!);
      });
    });
    larger.forEach((distance, index) => {
      const found = `${distance} from pin ${index}, usually ${usual[index]}`;
      assert.ok(distance >= usual[index] - 2, found);
    });
  });
});

test("the clinic drives past names beside each other on every quarter frame", () => {
  const [route] = LEVEL_ROUTES.filter(([start, end]) => {
    return start.y === 0.5 && end.y === 0.53;
  });
  WIDE_LETTERS.forEach((letter) => {
    const input = makeInputWithWideNames({ route, letter });
    getQuarterFrames({ from: 41, to: 102 }).forEach((frame) => {
      const drawn = readFrame({ frame, input });
      const name = `${letter} f${frame}`;
      assertSitesAreNamed({ drawn, input, name });
      assertWordsStandFree({ drawn, input, name });
    });
  });
});
