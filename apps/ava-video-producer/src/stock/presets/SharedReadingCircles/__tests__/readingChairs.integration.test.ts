import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawReading,
  getPlace,
  getTableFrames,
  READING_INPUTS,
  readingStage,
} from "./readingStage";
import type { Input } from "../SharedReadingCircles.schema";

const { timingThemes } = readingStage;
const { default: usual, changed, sideFour, sideThree } = READING_INPUTS;

/** The readers who sit in their chairs in a frame. */
function _listSeatedReaders({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): string[] {
  return input.readingGroups.flatMap(({ learnerIds }, index) => {
    const { landed } = getTableFrames({ input, index });
    const [carrier, ...others] = learnerIds;
    return frame >= landed ? [carrier, ...others] : others;
  });
}

test("a seated reader stays in the chair while it moves up", () => {
  const [firstTheme] = timingThemes;
  timingThemes.forEach((themeName) => {
    const inputs =
      themeName === firstTheme
        ? [usual, sideFour, sideThree, changed]
        : [usual, sideFour];
    inputs.forEach((input) => {
      getQuarterFrames({ from: 23, to: 106 }).forEach((frame) => {
        const markup = drawReading({ frame, input, themeName });
        _listSeatedReaders({ input, frame }).forEach((value) => {
          const [reader, chair] = ["data-reader-id", "data-reading-seat"].map(
            (name) => {
              return getPlace({ markup, name, value });
            },
          );
          const distance = Math.hypot(reader.x - chair.x, reader.y - chair.y);
          const where = `${themeName} ${input.startingShelf} ${value}`;
          assert.ok(distance < 0.01, `${where} f${frame} ${distance}`);
        });
      });
    });
  });
});

test("the chairs of a table move up together from the front shelf", () => {
  const { learnerIds } = usual.readingGroups[0];
  getQuarterFrames({ from: 44, to: 94 }).forEach((frame) => {
    const markup = drawReading({ frame });
    const [first, second] = learnerIds.map((value) => {
      return getPlace({ markup, name: "data-reading-seat", value }).y;
    });
    assert.equal(first, second, `f${frame}`);
  });
});

test("a slower tempo gives the seats more time and moves no cue", () => {
  const themes = [undefined, "slow-tempo"];
  const [usualChair, slowChair] = themes.map((themeName) => {
    const markup = drawReading({ frame: 60, themeName });
    return getPlace({ markup, name: "data-reading-seat", value: "b" }).y;
  });
  const atTable = getPlace({
    markup: drawReading({ frame: 94 }),
    name: "data-reading-seat",
    value: "b",
  }).y;
  assert.ok(slowChair < usualChair && usualChair < atTable);
  [14, 94, 108, 116, 132, 150].forEach((frame) => {
    const [first, second] = themes.map((themeName) => {
      return drawReading({ frame, themeName });
    });
    assert.equal(first, second, `f${frame}`);
  });
});
