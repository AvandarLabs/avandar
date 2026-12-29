import assert from "node:assert/strict";
import test from "node:test";
import {
  BUILT_IN_THEMES,
  DRAFT_INPUTS,
  DRAFT_NAMES,
  TALL_PHRASE_INPUT,
} from "./draftStage";
import { listTravelHindrances } from "./listHindrances";

/** Themes that move or enlarge what a phrase has to pass. */
const WIDE_THEMES = [
  "widest-tracking-classic",
  "widest-tracking-inter-studio",
  "widest-tracking-tall",
  "thickest-lines",
  "wildest-lines",
  "classic-type-96-spaced-0",
  "classic-type-40-spaced-0.4",
];

test("every phrase is seen whole in any layout, order and length of words", () => {
  DRAFT_NAMES.forEach((name) => {
    const input = DRAFT_INPUTS[name];
    const hindrances = listTravelHindrances({ input, themeName: "classic" });
    assert.deepEqual(hindrances, [], name);
  });
});

test("a phrase with no room over the title leaves the sentence beside it", () => {
  BUILT_IN_THEMES.forEach((themeName) => {
    const input = TALL_PHRASE_INPUT;
    const hindrances = listTravelHindrances({ input, themeName });
    assert.deepEqual(hindrances, [], themeName);
  });
});

WIDE_THEMES.forEach((themeName) => {
  test(`every phrase is seen whole in large letters and lines: ${themeName}`, () => {
    (["changed", "dense", "longParts", "longTitle"] as const).forEach(
      (name) => {
        const input = DRAFT_INPUTS[name];
        const hindrances = listTravelHindrances({ input, themeName });
        assert.deepEqual(hindrances, [], name);
      },
    );
  });
});
