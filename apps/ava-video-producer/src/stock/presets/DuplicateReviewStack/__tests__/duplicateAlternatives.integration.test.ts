/** The alternatives that closed in are named on the stack they stand in. */
import assert from "node:assert/strict";
import test from "node:test";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getDistance,
  getUnion,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { INPUTS, readFrame, STACKS } from "./duplicateStage";

test("the alternatives' name stands on the first edge in sight", () => {
  STACKS.filter((name) => {
    return name !== "dense";
  }).forEach((name) => {
    const { cards, texts } = readFrame({ name, frame: 106 });
    INPUTS[name].groups.forEach(({ id, retainedId, records }) => {
      if (retainedId === null) {
        return;
      }
      const own = cards.filter(({ group }) => {
        return group === id;
      });
      const front = own[own.length - 1];
      const first = own[own.length - 2];
      assert.equal(front.id, retainedId, name);
      assert.equal(
        first.id,
        records.find((record) => {
          return record.id !== retainedId;
        })!.id,
      );
      const caption = texts.find(({ label, left }) => {
        const isOwn = left > front.box.left && left < front.box.right;
        return label === INPUTS[name].labels.alternatives && isOwn;
      })!;
      assert.ok(caption, name);
      const letters = getLetterBoxFromDrawnText(caption);
      // The edge in sight is what sticks out under the retained card.
      assert.ok(letters.top >= front.box.bottom, name);
      assert.ok(letters.bottom <= first.box.bottom, name);
      assert.ok(letters.right <= first.box.right, name);
      assert.equal(caption.pieces.length, 1, name);
      texts.forEach((other) => {
        const isOther = other !== caption;
        const box = getLetterBoxFromDrawnText(other);
        const isSeen = other.pieces.some((piece) => {
          return isOverlapping(piece, letters);
        });
        assert.ok(!isOther || !isSeen || !isOverlapping(box, letters), name);
      });
    });
  });
});

test("a name too long for that edge touches the stack and is joined to it", () => {
  const name = "dense";
  const { cards, ink, texts } = readFrame({ name, frame: 114 });
  const [{ id }] = INPUTS[name].groups;
  const own = cards.filter(({ group }) => {
    return group === id;
  });
  const front = own[own.length - 1].box;
  const first = own[own.length - 2].box;
  const mark = getUnion(
    ink.filter(({ data }) => {
      return data["data-alternatives-of"] === id;
    }),
  )!;
  assert.ok(mark.top > front.bottom && mark.top < first.bottom);
  assert.ok(Math.abs(mark.right - first.left) <= 1);
  const stackBottom = Math.max(
    ...own.map(({ box }) => {
      return box.bottom;
    }),
  );
  const caption = texts.find(({ label, top, left }) => {
    const isBeside = Math.abs(left - front.left) < 1;
    return (
      label === INPUTS[name].labels.alternatives &&
      isBeside &&
      top > stackBottom - 6
    );
  })!;
  const { top } = getLetterBoxFromDrawnText(caption);
  assert.ok(top >= stackBottom && top <= stackBottom + 6, String(top));
  assert.ok(getDistance(mark, caption) <= 4);
});
