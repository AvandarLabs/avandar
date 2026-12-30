import assert from "node:assert/strict";
import test from "node:test";
import { getTypedSql } from "./getTypedSql";

const DATASET = '"00000000-0000-4000-8000-000000000240"';
const TEXT = `SELECT 1\nFROM ${DATASET}\nLIMIT 5;`;
const TYPING = { at: 370, text: TEXT };
const MENTION_AT = TEXT.indexOf(DATASET);
const MENTION_END = MENTION_AT + DATASET.length;
/** How many characters are typed on each frame from the first one. */
const LENGTHS = Array.from({ length: TEXT.length + 20 }, (_, index) => {
  return index;
});

test("the SQL is typed one character a frame when nothing is mentioned", () => {
  LENGTHS.forEach((length) => {
    assert.equal(
      getTypedSql({ ...TYPING, frame: 370 + length }),
      TEXT.slice(0, length),
    );
  });
});

test("a mentioned dataset is whole from its first character's frame", () => {
  LENGTHS.filter((length) => {
    return length > MENTION_AT && length < MENTION_END;
  }).forEach((length) => {
    assert.equal(
      getTypedSql({ ...TYPING, frame: 370 + length, mention: DATASET }),
      TEXT.slice(0, MENTION_END),
      `${length} characters`,
    );
  });
});

test("the text around a mention keeps its frames", () => {
  LENGTHS.filter((length) => {
    return length <= MENTION_AT || length >= MENTION_END;
  }).forEach((length) => {
    const frame = 370 + length;
    assert.equal(
      getTypedSql({ ...TYPING, frame, mention: DATASET }),
      getTypedSql({ ...TYPING, frame }),
      `${length} characters`,
    );
  });
});
