import assert from "node:assert/strict";
import test from "node:test";
/** Every word and mark of the bridge in its own room, under every theme. */
import { prop } from "@avandar/utils";
import {
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getInputNames,
  getWord,
  getWords,
  INPUTS,
  readFrame,
  themeNames,
  type ArgumentFrame,
} from "./argumentStage";
import type { Input } from "../ArgumentBridge.schema";

const CANVAS = { left: 20, top: 24, right: 940, bottom: 576 };
/** Cards, posts, the joined rail, both stubs, the conclusion and the hold. */
const FRAMES = [36, 56, 84, 98, 99, 111, 118, 130, 149];

type Checked = Readonly<{
  read: ArgumentFrame;
  input: Input;
  /** Names the frame in a failure. */
  where: string;
}>;

/** Words stay on the stage, off each other and off every line. */
function _assertWordsAreClear({ read, where }: Checked): void {
  const { rail, posts, lowerStub, upperStub } = read;
  const words = getWords(read);
  words.forEach((word, index) => {
    assert.ok(isInside(word, CANVAS), `${where}: ${word.label} outside`);
    words.slice(index + 1).forEach((other) => {
      assert.ok(
        !isOverlapping(word, other),
        `${where}: ${word.label}, ${other.label}`,
      );
    });
    [rail, ...posts, lowerStub, upperStub].forEach((line) => {
      assert.ok(
        !line || !isOverlapping(word, line),
        `${where}: ${word.label} on a line`,
      );
    });
  });
}

/** Every card holds its own reason and nothing else. */
function _assertCardsHoldReasons({ read, input, where }: Checked): void {
  const { cards, rail } = read;
  assert.equal(cards.length, input.premises.length, where);
  cards.forEach((card, index) => {
    assert.ok(isInside(card, CANVAS), where);
    const inside = getWords(read).filter((word) => {
      return isOverlapping(word, card);
    });
    assert.deepEqual(inside.map(prop("label")), [input.premises[index].text]);
    assert.ok(isInside(inside[0], card), `${where}: card ${index}`);
    assert.ok(!rail || !isOverlapping(rail, card), `${where}: rail on a card`);
  });
}

themeNames.forEach((themeName) => {
  test(`all words are clear of marks and each other under ${themeName}`, () => {
    getInputNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      FRAMES.forEach((frame) => {
        const read = readFrame({ frame, input, themeName });
        const checked = { read, input, where: `${name} f${frame}` };
        _assertWordsAreClear(checked);
        _assertCardsHoldReasons(checked);
        const { brackets } = read;
        assert.ok(!brackets || isInside(brackets, CANVAS), checked.where);
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the conclusion stands right over the connective under ${themeName}`, () => {
    getInputNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      [130, 149].forEach((frame) => {
        const read = readFrame({ frame, input, themeName });
        const conclusion = getWord(read, input.conclusion);
        const connective = getWord(read, input.connectorText);
        const { upperStub, cards, rail } = read;
        assert.ok(conclusion && connective && upperStub && rail);
        const gap = connective.top - conclusion.bottom;
        assert.ok(gap >= 12 && gap <= 28, `${name}: ${gap}`);
        assert.ok(upperStub.top >= conclusion.bottom + 1, name);
        assert.ok(upperStub.bottom <= connective.top - 1, name);
        assert.ok(connective.bottom < rail.top, name);
        const heading = getWord(read, input.premiseHeading);
        if (input.premiseHeading) {
          assert.ok(heading!.top >= cards[0].bottom + 6, name);
        }
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`posts run from their card to the rail and end there under ${themeName}`, () => {
    (["default", "requires", "long"] as const).forEach((name) => {
      const input = INPUTS[name];
      const { posts, rail, cards } = readFrame({
        frame: 149,
        input,
        themeName,
      });
      assert.ok(rail);
      assert.ok(rail.bottom - rail.top <= 12, `${name}: a rail too thick`);
      assert.equal(posts.length, cards.length);
      posts.forEach((post, index) => {
        const card = cards[index];
        const center = (card.left + card.right) / 2;
        assert.ok(Math.abs((post.left + post.right) / 2 - center) <= 2, name);
        assert.ok(post.top >= rail.top && post.top <= rail.bottom, name);
        assert.ok(Math.abs(post.bottom - card.top) <= 3, name);
      });
    });
  });
});

test("the bridge stands in the middle of the stage", () => {
  (["default", "changed", "long"] as const).forEach((name) => {
    const read = readFrame({ frame: 149, input: INPUTS[name] });
    const words = getWords(read);
    const top = Math.min(
      ...words.map((word) => {
        return word.top;
      }),
    );
    const bottom = Math.max(
      ...words.map((word) => {
        return word.bottom;
      }),
    );
    assert.ok(Math.abs((top + bottom) / 2 - 300) <= 12, `${top} ${bottom}`);
  });
});
