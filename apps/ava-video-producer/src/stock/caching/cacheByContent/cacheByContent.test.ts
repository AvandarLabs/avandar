import assert from "node:assert/strict";
import test from "node:test";
import { cacheByContent } from "./cacheByContent";

type Input = { size: number; name: string };

function _makeCountedPlan() {
  const calls: Input[] = [];
  const getPlan = cacheByContent((input: Input) => {
    calls.push(input);
    return { doubled: [input.size * 2], name: input.name };
  });
  return { calls, getPlan };
}

test("equal inputs share one result, whichever object they come in", () => {
  const { calls, getPlan } = _makeCountedPlan();
  const plan = getPlan({ size: 2, name: "a" });
  assert.deepEqual(plan, { doubled: [4], name: "a" });
  assert.equal(getPlan({ size: 2, name: "a" }), plan);
  assert.equal(calls.length, 1);
});

test("any difference in the input is worked out on its own", () => {
  const { calls, getPlan } = _makeCountedPlan();
  assert.deepEqual(getPlan({ size: 2, name: "a" }).doubled, [4]);
  assert.deepEqual(getPlan({ size: 3, name: "a" }).doubled, [6]);
  assert.equal(getPlan({ size: 2, name: "b" }).name, "b");
  assert.equal(calls.length, 3);
});

test("a caller cannot change what the next one reads", () => {
  const { getPlan } = _makeCountedPlan();
  const plan = getPlan({ size: 2, name: "a" });
  assert.throws(() => {
    plan.doubled.push(1);
  }, TypeError);
  assert.deepEqual(getPlan({ size: 2, name: "a" }).doubled, [4]);
});

test("an input that is refused is refused every time", () => {
  const getPlan = cacheByContent((_input: string) => {
    throw new Error("no way there");
  });
  assert.throws(() => {
    return getPlan("a");
  }, /no way there/);
  assert.throws(() => {
    return getPlan("a");
  }, /no way there/);
});
