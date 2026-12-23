/** The supporter's name goes with them and never runs across a line. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  getInkByData,
  getInputNames,
  INPUTS,
  OPENING,
  readFrame,
  type ConversationFrame,
} from "./conversationStage";
import { getLetterBoxFromDrawnText } from "./getLetterBoxFromDrawnText";
import {
  getDistance,
  getUnion,
  isOverlapping,
  type Box,
} from "./getPaintedInkFromMarkup";
import { getQuarterFrames } from "./makePresetStage";

/** Everything a name has to keep away from. */
function _getObstacles(ink: ConversationFrame["ink"]): Box[] {
  return [
    ...getInkByData({ ink, name: "data-furniture" }),
    ...getInkByData({ ink, name: "data-partition" }),
    ...getInkByData({ ink, name: "data-room" }),
  ];
}

[
  "classic",
  "heavy-lines",
  "wildest-lines",
  "thickest-lines",
  "inter-studio",
  "widest-tracking-classic",
  "widest-tracking-tall",
  "widest-tracking-inter-studio",
].forEach((themeName) => {
  const names = (["default", "door", "dense", "loose"] as const).filter(
    (name) => {
      return getInputNames(themeName).includes(name);
    },
  );
  names.forEach((name) => {
    test(`the supporter's name keeps 4 units from rooms, walls and chairs under ${themeName} (${name})`, () => {
      getQuarterFrames({ from: 0, to: 114 }).forEach((frame) => {
        const { tag, ink } = readFrame({
          frame,
          input: INPUTS[name],
          themeName,
        });
        if (tag) {
          const letters = getLetterBoxFromDrawnText(tag);
          _getObstacles(ink).forEach((obstacle) => {
            const distance = getDistance(letters, obstacle);
            assert.ok(distance >= 4, `f${frame}: ${distance}`);
          });
        }
      });
    });

    test(`the supporter's name is under the waiting chair from f83 under ${themeName} (${name})`, () => {
      [83, 84, 112, 150].forEach((frame) => {
        const { tag, ink } = readFrame({
          frame,
          input: INPUTS[name],
          themeName,
        });
        const chair = getUnion(
          getInkByData({
            ink,
            name: "data-furniture",
            value: "waiting-chair",
          }),
        )!;
        assert.ok(tag, `f${frame}: no name`);
        assert.ok(tag.top >= chair.bottom + 4, `f${frame}`);
        assert.ok(tag.left > 650 && tag.right < 912, `f${frame}`);
      });
    });
  });
});

test("the supporter's name is gone while they pass the wall", () => {
  const passing = getQuarterFrames({ from: 44, to: 83 }).map((frame) => {
    return readFrame({ frame, input: INPUTS.default });
  });
  passing.forEach(({ supporter, tag }) => {
    assert.ok(!(tag && isOverlapping(supporter!, OPENING)));
  });
});

test("a blank name paints nothing at any frame", () => {
  getQuarterFrames({ from: 0, to: 114 }).forEach((frame) => {
    const { tag } = readFrame({ frame, input: INPUTS.nameless });
    assert.equal(tag, undefined);
  });
});
