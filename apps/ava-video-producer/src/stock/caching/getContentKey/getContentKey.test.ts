import assert from "node:assert/strict";
import test from "node:test";
import { getContentKey } from "./getContentKey";

test("equal content has one key, whichever object it comes in", () => {
  assert.equal(
    getContentKey({ text: "a", box: { width: 1 } }),
    getContentKey({ text: "a", box: { width: 1 } }),
  );
});

test("contents that plain JSON writes alike keep their own keys", () => {
  const keys = [Infinity, -Infinity, NaN, null, "null", 0].map((width) => {
    return getContentKey({ width });
  });
  assert.equal(new Set(keys).size, keys.length, keys.join("\n"));
});
