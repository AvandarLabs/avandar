/** A receipt's first sight, what its docking closes, and the hold. */
import assert from "node:assert/strict";
import { isInside } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getBox,
  getCues,
  getInkWithData,
  getMovingNames,
  getOpacity,
  INPUTS,
  readFrame,
  testUnderEveryTheme,
  VISIBLE_OPACITY,
  type InputName,
} from "./journalStage";

/** Whole frames from one to another, both included. */
function _getFrames({
  from,
  to,
}: Readonly<{ from: number; to: number }>): number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => {
    return from + index;
  });
}

/** The left edge of the pocket. */
function _getPocketX(name: InputName): number {
  return INPUTS[name].foldDirection === "horizontal" ? 808 : 690;
}

testUnderEveryTheme(
  "a receipt shows on its cue, inside the pocket's mouth",
  (themeName) => {
    getMovingNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      input.receipts.forEach((_, index) => {
        const { departAt } = getCues({ name, index, themeName });
        const place = `${name} receipt ${index}`;
        const before = readFrame({
          frame: departAt - 0.25,
          input,
          themeName,
        });
        assert.deepEqual(before.receipts[index], [], `${place}: early`);
        const first = readFrame({ frame: departAt, input, themeName });
        const ticket = first.receipts[index];
        assert.ok(getOpacity(ticket) >= VISIBLE_OPACITY, `${place}: late`);
        const box = getBox(ticket);
        const mouth = getInkWithData({
          ink: first.ink,
          name: "data-pocket-mouth",
        });
        assert.ok(mouth.length > 0, `${place}: no mouth to leave through`);
        assert.ok(isInside(box, getBox(mouth)), `${place}: ${box.left}`);
        assert.ok(box.right - box.left >= 4, `${place}: too thin to see`);
      });
    });
  },
);

testUnderEveryTheme(
  "a tab closes over the frames after its own receipt docks",
  (themeName) => {
    getMovingNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      input.receipts.forEach(({ entryId }, index) => {
        const { dockAt } = getCues({ name, index, themeName });
        const entry = input.entries.findIndex(({ id }) => {
          return id === entryId;
        });
        const rises = _getFrames({ from: dockAt - 1, to: dockAt + 6 }).map(
          (frame) => {
            return readFrame({ frame, input, themeName }).rises[entry];
          },
        );
        assert.deepEqual(rises.slice(0, 2), [28, 28], name);
        assert.ok(rises[2] < 28, `${name} ${index}: waits`);
        rises.slice(1).forEach((rise, step) => {
          assert.ok(rise <= rises[step], `${name} ${index}: opens again`);
        });
        assert.equal(rises.at(-1), 0, `${name} ${index}: still raised`);
      });
    });
  },
);

testUnderEveryTheme(
  "the pocket marks that all are out, and everything holds",
  (themeName) => {
    getMovingNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      const index = input.receipts.length - 1;
      const { departAt } = getCues({ name, index, themeName });
      const frames = _getFrames({ from: departAt, to: departAt + 14 });
      const marked = [...frames, 128].filter((frame) => {
        const { ink, receipts } = readFrame({ frame, input, themeName });
        const isMarked =
          getInkWithData({ ink, name: "data-pocket-emptied" }).length > 0;
        const isInPocket = receipts.flat().some(({ right }) => {
          return right > _getPocketX(name);
        });
        assert.ok(!(isMarked && isInPocket), `${name} f${frame}`);
        return isMarked;
      });
      assert.ok(!marked.includes(departAt), `${name}: marked at once`);
      assert.ok(marked.includes(128), `${name}: never marked`);
      const settled = readFrame({ frame: 128, input, themeName });
      [128.25, 139.5, 150, 168, 179].forEach((frame) => {
        const { markup } = readFrame({ frame, input, themeName });
        assert.equal(markup, settled.markup, `${name} f${frame}`);
      });
      const closed = new Set(
        input.receipts.map(({ entryId }) => {
          return entryId;
        }),
      );
      assert.deepEqual(
        settled.rises,
        input.entries.map(({ id }) => {
          return closed.has(id) ? 0 : 28;
        }),
      );
    });
  },
);
