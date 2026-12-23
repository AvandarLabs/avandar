/** The way each receipt takes from the pocket to its own note. */
import assert from "node:assert/strict";
import {
  isInside,
  isOverlapping,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getBox,
  getCues,
  grow,
  INPUTS,
  readFrame,
  testUnderEveryTheme,
  type InputName,
  type JournalFrame,
} from "./journalStage";

const STAGE_BOX: Box = { left: 0, top: 0, right: 960, bottom: 600 };
const MOVING = ["reversed", "reversed in rows"] as const;

/** The other notes, tabs, receipts and words a receipt may not touch. */
function _getObstacles({
  frame,
  name,
  index,
}: Readonly<{ frame: JournalFrame; name: InputName; index: number }>): Ink[] {
  const { entryId } = INPUTS[name].receipts[index];
  const others = [...frame.notes].flatMap(([id, ink]) => {
    return id === entryId ? [] : ink;
  });
  const rivals = frame.receipts.filter((_, other) => {
    return other !== index;
  });
  return [...others, ...rivals.flat()];
}

function _assertTravelsClear(themeName: string): void {
  MOVING.forEach((name) => {
    const input = INPUTS[name];
    const last = getCues({ name, index: 4, themeName });
    getQuarterFrames({ from: 60, to: last.dockAt })
      .filter((_, index) => {
        return themeName === "classic" || index % 4 === 0;
      })
      .forEach((at) => {
        const frame = readFrame({ frame: at, input, themeName });
        input.receipts.forEach((_, index) => {
          const { departAt, dockAt } = getCues({ name, index, themeName });
          if (at < departAt || at > dockAt) {
            return;
          }
          const place = `${name} f${at} receipt ${index}`;
          const box = getBox(frame.receipts[index]);
          assert.ok(isInside(box, STAGE_BOX), `${place}: off stage`);
          _getObstacles({ frame, name, index }).forEach((ink) => {
            assert.ok(
              !isOverlapping(box, ink),
              `${place}: ${JSON.stringify([box, ink])}`,
            );
          });
        });
      });
  });
}

function _assertDocks(themeName: string): void {
  MOVING.forEach((name) => {
    const input = INPUTS[name];
    input.receipts.forEach(({ entryId }, index) => {
      const { departAt, dockAt } = getCues({ name, index, themeName });
      const boxes = Array.from({ length: 21 }, (_position, step) => {
        const frame = readFrame({ frame: departAt + step, input, themeName });
        return getBox(frame.receipts[index]);
      });
      boxes.slice(1).forEach((box, step) => {
        const moved = Math.max(
          Math.abs(box.left - boxes[step].left),
          Math.abs(box.top - boxes[step].top),
        );
        assert.ok(moved > 1e-3, `${name} ${index} stops at step ${step}`);
      });
      const docked = readFrame({ frame: dockAt, input, themeName });
      const box = boxes[20];
      const note = getBox(docked.notes.get(entryId)!);
      // On the note, and no further off its edge than a line and its stray.
      assert.ok(isInside(box, grow(note, 1)), `${name} ${index}: beside`);
      const edge = input.foldDirection === "horizontal" ? "bottom" : "right";
      assert.ok(Math.abs(box[edge] - note[edge]) <= 3, `${name} ${index}`);
    });
  });
}

testUnderEveryTheme(
  "receipts travel to their own notes, clear of everything,",
  (themeName) => {
    _assertTravelsClear(themeName);
    _assertDocks(themeName);
  },
);
