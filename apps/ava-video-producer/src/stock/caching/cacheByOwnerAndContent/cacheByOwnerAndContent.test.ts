import assert from "node:assert/strict";
import test from "node:test";
import { cacheByOwnerAndContent } from "./cacheByOwnerAndContent";

type Motion = { ease: (progress: number) => number };

test("each owner keeps its own results, even where owners look alike", () => {
  const calls: number[] = [];
  const getPose = cacheByOwnerAndContent(
    (motion: Motion, input: { progress: number }) => {
      calls.push(input.progress);
      return motion.ease(input.progress);
    },
  );
  const linear: Motion = {
    ease: (progress) => {
      return progress;
    },
  };
  const squared: Motion = {
    ease: (progress) => {
      return progress ** 2;
    },
  };
  assert.equal(getPose(linear, { progress: 0.5 }), 0.5);
  assert.equal(getPose(squared, { progress: 0.5 }), 0.25);
  assert.equal(getPose(linear, { progress: 0.5 }), 0.5);
  assert.deepEqual(calls, [0.5, 0.5]);
});
