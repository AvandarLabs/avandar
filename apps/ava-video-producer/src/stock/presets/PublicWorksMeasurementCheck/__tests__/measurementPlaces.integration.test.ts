import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { METADATA } from "../PublicWorksMeasurementCheck.metadata";
import {
  MEASUREMENT_INPUTS,
  MEASUREMENT_NAMES,
  measurementStage,
} from "./measurementStage";
import type { Input } from "../PublicWorksMeasurementCheck.schema";

const { drawShot, getMarkedBox, getMarkedInk, getTheme, paintThemes } =
  measurementStage;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
/** Everything that words stand beside. */
const PARTS = [
  "data-observer-figure",
  "data-tape-hand",
  "data-tape",
  "data-actual-structure",
  "data-promised-outline",
  "data-observed-mark",
  "data-promised-mark",
  "data-difference-bracket",
  "data-ruler",
];

/** Whether a theme's font has the letters of an input. */
function _hasLetters({
  input,
  themeName,
}: Readonly<{ input: Input; themeName: string }>): boolean {
  try {
    return drawShot({ frame: 30, input, themeName }).length > 0;
  } catch (error) {
    if (String(error).includes("unsupported-sequence")) {
      return false;
    }
    throw error;
  }
}

MEASUREMENT_NAMES.forEach((name) => {
  test(`no words run into words, people, marks or the structure: ${name}`, () => {
    const input = MEASUREMENT_INPUTS[name];
    const themes = paintThemes.filter((themeName) => {
      return _hasLetters({ input, themeName });
    });
    assert.ok(themes.length > paintThemes.length / 2, name);
    themes.forEach((themeName) => {
      [30, 60, 90, 150].forEach((frame) => {
        const shot = { frame, input, themeName };
        const where = `${name} ${themeName} f${frame}`;
        const markup = drawShot(shot);
        assert.deepEqual(listWordClashes({ markup }), [], where);
        const parts = PARTS.flatMap((part) => {
          return getMarkedInk({ ...shot, name: part });
        });
        assert.ok(parts.length > 6, where);
        getWordsFromMarkup(markup).forEach((word) => {
          const struck = parts.filter((ink) => {
            return isOverlapping(word, ink);
          });
          assert.deepEqual(struck, [], `${where} ${word.label}`);
        });
      });
    });
  });
});

test("whoever pulls the tape walks past every word and never touches one", () => {
  (["dense", "default", "longest"] as const).forEach((name) => {
    const input = MEASUREMENT_INPUTS[name];
    getQuarterFrames({ from: 36, to: 110 }).forEach((frame) => {
      const shot = { frame, input };
      const where = `${name} f${frame}`;
      const markup = drawShot(shot);
      assert.deepEqual(listWordClashes({ markup }), [], where);
      const person = getMarkedBox({
        ...shot,
        name: "data-observer-figure",
        value: "b",
      })!;
      assert.ok(isInside(person, STAGE), where);
      getWordsFromMarkup(markup).forEach((word) => {
        assert.ok(!isOverlapping(word, person), `${where} ${word.label}`);
      });
      ["data-ruler", "data-actual-structure"].forEach((part) => {
        getMarkedInk({ ...shot, name: part }).forEach((ink) => {
          assert.ok(!isOverlapping(ink, person), `${where} ${part}`);
        });
      });
    });
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed"] as const).forEach((name) => {
      [30, 150].forEach((frame) => {
        const markup = drawShot({
          frame,
          input: MEASUREMENT_INPUTS[name],
          themeName,
        });
        assert.deepEqual(
          listFaintWords({ markup, ground }),
          [],
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});

test("the promise is dashed and never stronger than what was built", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const getStrength = (name: string): number => {
      return Math.max(
        ...getMarkedInk({ frame: 150, themeName, name }).map(
          ({ color, opacity }) => {
            return getPaintedContrast({ fill: color, opacity, ground });
          },
        ),
      );
    };
    assert.ok(getStrength("data-promised-outline") >= 1.5, themeName);
    assert.ok(
      getStrength("data-promised-outline") <=
        getStrength("data-actual-structure") + 0.01,
      themeName,
    );
  });
  assert.match(
    drawShot({ frame: 150 }).split("data-promised-outline")[1],
    /^[^/]*stroke-dasharray/,
  );
});

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 14, 36, 41, 69, 96, 107.75, 108, 112, 123, 150, 179];
  const order = [...frames, ...[...frames].reverse(), 64.5, 109.25, 27];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = measurementStage.makeElement({
      frame,
      input: MEASUREMENT_INPUTS.nearEqual,
    });
    assert.equal(
      await tree.draw(element),
      await tree.drawFresh(element),
      `f${frame}`,
    );
  }, Promise.resolve());
});

test("the described beats follow each other and name the real cues", () => {
  const beats = METADATA.motionBeats;
  beats.slice(1).forEach(({ startFrame }, index) => {
    assert.equal(startFrame, beats[index].endFrame + 1);
  });
  assert.deepEqual(
    beats.map(({ startFrame }) => {
      return startFrame;
    }),
    [0, 36, 108, 123],
  );
});
