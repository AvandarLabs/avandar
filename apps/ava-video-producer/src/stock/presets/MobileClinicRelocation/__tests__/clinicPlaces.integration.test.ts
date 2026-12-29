/** Where things stand: nothing that is painted touches anything else. */
import assert from "node:assert/strict";
import test from "node:test";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  assertPaintStandsFree,
  assertSitesAreNamed,
  assertWordsStandFree,
} from "./clinicClearance";
import {
  INPUTS,
  isDrawable,
  makeInputWithSites,
  ROUTES,
  type InputName,
} from "./clinicInputs";
import { getFrames, getInkByData, readFrame, themeNames } from "./clinicStage";
import type { Input } from "../MobileClinicRelocation.schema";

/** One frame of each step, and of each emphasis. */
const SCENES = [36, 46, 67, 84, 102, 108, 125, 150];
/** The fullest inputs, one for each way of being full. */
const FULLEST: InputName[] = [
  "default",
  "most-rows",
  "rotated-letters",
  "at-signs",
  "short-then-long",
  "tall-words",
];

(Object.keys(INPUTS) as InputName[]).forEach((inputName) => {
  test(`everything stands free: classic ${inputName}`, () => {
    const input = INPUTS[inputName];
    SCENES.forEach((frame) => {
      const name = `${inputName} f${frame}`;
      const drawn = readFrame({ frame, input });
      assertPaintStandsFree({ drawn, input, name });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`everything stands free in the fullest inputs: ${themeName}`, () => {
    FULLEST.filter((inputName) => {
      return isDrawable({ themeName, inputName });
    }).forEach((inputName) => {
      const input: Input = INPUTS[inputName];
      [46, 108, 125, 150].forEach((frame) => {
        const name = `${themeName} ${inputName} f${frame}`;
        const drawn = readFrame({ frame, input, themeName });
        assertPaintStandsFree({ drawn, input, name });
      });
    });
  });
});

/** Themes with the widest lines, the loosest letters and the wildest ink. */
const WIDEST_THEMES = [
  "classic",
  "thickest-lines",
  "wildest-lines",
  "widest-tracking-tall",
];

WIDEST_THEMES.forEach((themeName) => {
  test(`both sites are named clear of the clinic on any road: ${themeName}`, () => {
    ROUTES.forEach((route) => {
      const input = makeInputWithSites(route);
      const isClassic = themeName === "classic";
      const frames = isClassic
        ? getFrames({ from: 48, to: 104, step: 2 })
        : [41, 58, 67, 76, 102];
      frames.forEach((frame) => {
        const drawn = readFrame({ frame, input, themeName });
        const name = `${themeName} ${JSON.stringify(route)} f${frame}`;
        assertSitesAreNamed({ drawn, input, name });
        assertWordsStandFree({ drawn, input, name });
      });
    });
  });
});

/** The road is 18 wide, and hand-drawn edges stray up to 1.5 from theirs. */
const ROAD_WIDTHS = { least: 18, most: 21 };

WIDEST_THEMES.forEach((themeName) => {
  test(`the road is as wide as ever under any line weight: ${themeName}`, () => {
    const [level] = ROUTES.filter(([start, end]) => {
      return start.y === end.y;
    });
    const input = makeInputWithSites(level);
    const { ink } = readFrame({ frame: 67, input, themeName });
    const { top, bottom } = getUnion(getInkByData({ ink, name: "data-road" }))!;
    const width = bottom - top;
    assert.ok(width >= ROAD_WIDTHS.least - 0.01, `${width} wide`);
    assert.ok(width <= ROAD_WIDTHS.most, `${width} wide`);
  });
});

/** The globe is 88 across, with half of its widest line on either side. */
const WIDEST_GLOBE = 97;

test("the clinic passes both names at a distance on every quarter frame", () => {
  [INPUTS.default, INPUTS["long-characters-reversed"]].forEach((input) => {
    getQuarterFrames({ from: 41, to: 102 }).forEach((frame) => {
      const drawn = readFrame({ frame, input });
      assertSitesAreNamed({ drawn, input, name: `f${frame}` });
    });
  });
});

test("the globe stands free while it is there", () => {
  ["classic", "thickest-lines", "wildest-lines"].forEach((themeName) => {
    ROUTES.slice(0, 4).forEach((route) => {
      const input = {
        ...makeInputWithSites(route),
        view: "globe-to-local" as const,
      };
      [12, 30, 48].forEach((frame) => {
        const drawn = readFrame({ frame, input, themeName });
        assertWordsStandFree({ drawn, input, name: `${themeName} f${frame}` });
        const globe = getUnion(
          getInkByData({ ink: drawn.ink, name: "data-globe" }),
        );
        const width = globe ? globe.right - globe.left : 0;
        assert.ok(width <= WIDEST_GLOBE, `${themeName}: ${width} wide`);
      });
    });
  });
});
