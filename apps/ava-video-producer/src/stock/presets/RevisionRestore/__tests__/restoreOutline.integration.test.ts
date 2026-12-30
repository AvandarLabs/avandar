/** An outline leaves the saved card, clears all copy, and ends in place. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  assertClearOfCopy,
  assertSameBox,
  DOCUMENT,
  getBounds,
  getOutline,
  getSelectedCard,
} from "./outlineInk";
import { INPUTS } from "./revisionStage";
import { getFrames } from "./themeStage";

Object.keys(INPUTS).forEach((inputName) => {
  test(`${inputName}: the outline starts on the card and ends on the document`, () => {
    assert.deepEqual(getOutline({ frame: 43, inputName }), []);
    assertSameBox({
      actual: getBounds(getOutline({ frame: 44, inputName })),
      expected: getSelectedCard(inputName),
      context: "f44",
    });
    assertSameBox({
      actual: getBounds(getOutline({ frame: 90, inputName })),
      expected: DOCUMENT,
      context: "f90",
    });
  });

  test(`${inputName}: the outline never touches a live or saved glyph`, () => {
    ["classic", "heavy-lines", "wildest-lines"].forEach((themeName) => {
      assertClearOfCopy({
        inputName,
        themeName,
        frames: [
          ...getFrames({ from: 44, to: 110 }),
          ...getFrames({ from: 84, to: 92, step: 0.25 }),
        ],
      });
    });
  });
});
