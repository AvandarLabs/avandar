import assert from "node:assert/strict";
import test from "node:test";
import { makeContentIds } from "./makeContentIds";

test("equal content shares an id and other content never does", () => {
  const getId = makeContentIds(JSON.stringify);
  const bold = getId({ weight: 700 });
  assert.equal(getId({ weight: 700 }), bold);
  assert.notEqual(getId({ weight: 400 }), bold);
});

test("an object is read once", () => {
  const reads: object[] = [];
  const getId = makeContentIds((content) => {
    reads.push(content);
    return JSON.stringify(content);
  });
  const style = { weight: 700 };
  assert.equal(getId(style), getId(style));
  assert.deepEqual(reads, [style]);
});

test("an id is not given out again once its content was forgotten", () => {
  const getId = makeContentIds(JSON.stringify);
  const ids = Array.from({ length: 5000 }, (_, weight) => {
    return getId({ weight });
  });
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(!ids.includes(getId({ weight: 0 })));
});
