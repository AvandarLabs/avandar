import assert from "node:assert/strict";
import test from "node:test";
import { cacheByMarkup } from "./cacheByMarkup";

/** A reader of the numbers in a frame that counts how often it reads. */
function _makeCountedReader() {
  const reads: string[] = [];
  const read = cacheByMarkup((markup: string) => {
    reads.push(markup);
    return [...markup.matchAll(/\d+/g)].map(([number]) => {
      return Number(number);
    });
  });
  return { read, reads };
}

test("the same markup is read once, and other markup on its own", () => {
  const { read, reads } = _makeCountedReader();
  const padding = " ".repeat(20_000);
  assert.deepEqual(read(`${padding}1`), [1]);
  assert.deepEqual(read(`${padding}2`), [2]);
  assert.deepEqual(read(`${padding}1`), [1]);
  assert.equal(reads.length, 2);
});

test("a caller cannot change what the next caller reads", () => {
  const { read } = _makeCountedReader();
  assert.throws(() => {
    read("1 2").reverse();
  }, TypeError);
  assert.deepEqual(read("1 2"), [1, 2]);
});

test("a refused frame is refused again", () => {
  const read = cacheByMarkup((markup: string) => {
    assert.ok(!markup.includes("<use"), "Unsupported");
    return markup.length;
  });
  assert.throws(() => {
    read("<use>");
  }, /Unsupported/);
  assert.throws(() => {
    read("<use>");
  }, /Unsupported/);
});
