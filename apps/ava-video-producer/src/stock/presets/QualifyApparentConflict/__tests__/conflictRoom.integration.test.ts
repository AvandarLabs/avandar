import assert from "node:assert/strict";
import test from "node:test";
/** Each claim with its context in one panel, and a balanced held group. */
import { prop } from "@avandar/utils";
import {
  getDistance,
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getInputNames,
  getMark,
  getWords,
  INPUTS,
  readFrame,
  themeNames,
  type ConflictFrame,
} from "./conflictStage";
import type { Input } from "../QualifyApparentConflict.schema";

const CANVAS = { left: 24, top: 24, right: 936, bottom: 576 };
/** The empty panels, both pairs, the move, the divider, brace and words. */
const FRAMES = [25, 44, 60, 77, 100, 110, 113, 124, 126, 149];

type Checked = {
  read: ConflictFrame;
  input: Input;
  /** Names the frame in a failure. */
  where: string;
};

/** Words stay on the stage, off each other, the divider and the brace. */
function _assertWordsAreClear({ read, where }: Readonly<Checked>): void {
  const words = getWords(read);
  words.forEach((word, index) => {
    assert.ok(isInside(word, CANVAS), `${where}: ${word.label} outside`);
    words.slice(index + 1).forEach((other) => {
      assert.ok(
        !isOverlapping(word, other),
        `${where}: ${word.label}, ${other.label}`,
      );
    });
    [read.divider, read.brace].forEach((mark) => {
      assert.ok(!mark || !isOverlapping(word, mark), where);
    });
  });
}

/** Each panel holds a claim and its own context, on the authored sides. */
function _assertPairs({ read, input, where }: Readonly<Checked>): void {
  read.panels.forEach((panel, index) => {
    const pair = getWords(read)
      .filter((word) => {
        return isOverlapping(word, panel);
      })
      .sort((first, second) => {
        return first.top - second.top;
      });
    const { claim, context } = input.statements[index];
    assert.deepEqual(
      pair.map(prop("label")),
      input.contextPlacement === "above" ? [context, claim] : [claim, context],
      where,
    );
    pair.forEach((word) => {
      assert.ok(isInside(word, panel), `${where}: ${word.label}`);
    });
    assert.ok(getDistance(pair[0], pair[1]) >= 12, where);
  });
}

/** The question mark and the divider stay in the gap between the panels. */
function _assertGap({ read, where }: Readonly<Checked>): void {
  const { panels, divider, ink } = read;
  const [first, second] = panels;
  assert.equal(panels.length, 2, where);
  assert.ok(!isOverlapping(first, second), where);
  const mark = getMark(read);
  if (mark.opacity > 0) {
    assert.ok(mark.left >= first.right, where);
    assert.ok(mark.right <= second.left, where);
  }
  if (divider) {
    assert.ok(divider.left > first.right + 8, where);
    assert.ok(divider.right < second.left - 8, where);
    assert.ok(divider.bottom <= first.bottom + 2, where);
    ink.forEach((box) => {
      if ("data-joining-brace" in box.data) {
        assert.ok(!isOverlapping(divider, box), `${where}: on the brace`);
      }
    });
  }
}

themeNames.forEach((themeName) => {
  test(`every claim shares its panel with its context under ${themeName}`, () => {
    getInputNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      FRAMES.forEach((frame) => {
        const read = readFrame({ frame, input, themeName });
        const checked = { read, input, where: `${name} f${frame}` };
        _assertWordsAreClear(checked);
        _assertGap(checked);
        if (frame >= 26) {
          _assertPairs(checked);
        }
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the held group is joined and in the middle under ${themeName}`, () => {
    getInputNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      [129, 149].forEach((frame) => {
        const read = readFrame({ frame, input, themeName });
        const { panels, brace } = read;
        assert.ok(brace);
        const centers = panels.map(({ left, right }) => {
          return (left + right) / 2;
        });
        const path = read.markup
          .split('data-joining-brace="true"')[1]
          .match(/ d="([^"]*)"/)![1];
        const numbers = path.match(/-?[\d.]+(?:e-?\d+)?/g)!.map(Number);
        const isRough = ["rough-lines", "wildest-lines"].includes(themeName);
        // A hand-drawn brace and panel each stray by up to 1.5 units.
        const slack = isRough ? 3.5 : 2;
        assert.ok(Math.abs(numbers[0] - centers[0]) <= slack, `${numbers[0]}`);
        assert.ok(Math.abs(numbers[1] - panels[0].bottom) <= slack, name);
        assert.ok(brace.right >= centers[1] - slack);
        assert.ok(brace.right <= centers[1] + slack + 8);
        const group = getUnion([...panels, brace, ...getWords(read)])!;
        assert.ok(panels[0].top <= 200, `${name}: ${panels[0].top}`);
        const middle = (group.top + group.bottom) / 2;
        assert.ok(Math.abs(middle - 300) <= 30, `${name}: ${middle}`);
      });
    });
  });
});
