import assert from "node:assert/strict";
import test from "node:test";
import { WindowCameraMotion } from "./WindowCameraMotion";

const canvas = { width: 1920, height: 1080 };

test("a flip-split card without frames of its own keeps its poses", () => {
  const poses = [
    {
      frame: 3,
      rotateY: 13.950156,
      opacity: 0.971779,
      x: -100.441125,
      split: 0,
    },
    { frame: 5, rotateY: 2.257672, opacity: 1, x: -16.255235, split: 0 },
    { frame: 7, rotateY: 0.185835, opacity: 1, x: -1.338009, split: 0 },
    { frame: 13, rotateY: 0, opacity: 1, x: 0, split: 0 },
    { frame: 14, rotateY: 0, opacity: 1, x: 0, split: 0.825623 },
  ];
  poses.forEach(({ frame, ...expected }) => {
    const pose = WindowCameraMotion.getFlipSplit({
      frame,
      at: 1,
      canvasWidth: canvas.width,
    });
    const actual = {
      rotateY: pose.rotateY,
      opacity: pose.opacity,
      x: pose.translateX,
      split: pose.split,
    };
    Object.entries(expected).forEach(([name, value]) => {
      const sampled = actual[name as keyof typeof actual];
      assert.ok(
        Math.abs(sampled - value) < 1e-5,
        `${name} at f${frame}: ${sampled}`,
      );
    });
  });
});

test("a flip-split card with frames of its own turns, meets, then parts on them", () => {
  const sample = (frame: number) => {
    return WindowCameraMotion.getFlipSplit({
      frame,
      at: 1,
      canvasWidth: canvas.width,
      durationInFrames: 21,
      split: { atFrame: 22, durationInFrames: 20 },
    });
  };
  assert.ok(sample(21).rotateY > 0);
  assert.equal(sample(21).split, 0);
  assert.equal(sample(22).rotateY, 0);
  assert.equal(sample(22).translateX, 0);
  assert.equal(sample(22).split, 0);
  assert.ok(sample(23).split > 0);
  assert.ok(sample(41).split < 1);
  assert.equal(sample(42).split, 1);
});

test("a gentle flip opens on the whole card edge-on and gathers speed", () => {
  const sample = ({
    frame,
    ease,
  }: Readonly<{ frame: number; ease?: "word" | "inOut" }>) => {
    return WindowCameraMotion.getFlipSplit({
      frame,
      at: 0,
      canvasWidth: canvas.width,
      durationInFrames: 28,
      ease,
    });
  };
  assert.equal(sample({ frame: -0.25, ease: "inOut" }).opacity, 0);
  assert.equal(sample({ frame: 0, ease: "inOut" }).opacity, 1);
  assert.equal(
    sample({ frame: 0, ease: "inOut" }).rotateY,
    sample({ frame: 0 }).rotateY,
  );
  const turns = [0, 1, 2, 3, 4, 5, 6].map((frame) => {
    return (
      sample({ frame, ease: "inOut" }).rotateY -
      sample({ frame: frame + 1, ease: "inOut" }).rotateY
    );
  });
  turns.slice(1).forEach((turn, index) => {
    assert.ok(turn > turns[index], turns.join());
  });
  assert.ok(sample({ frame: 27, ease: "inOut" }).rotateY > 0);
  assert.equal(sample({ frame: 28, ease: "inOut" }).rotateY, 0);
  assert.equal(sample({ frame: 28, ease: "inOut" }).split, 0);
  assert.equal(sample({ frame: 32, ease: "inOut" }).split, 1);
  [0, 3, 10].forEach((frame) => {
    assert.deepEqual(sample({ frame, ease: "word" }), sample({ frame }));
  });
});

test("naming the default ease keeps the default flip", () => {
  [3, 7, 13, 14].forEach((frame) => {
    const input = { frame, at: 1, canvasWidth: canvas.width };
    assert.deepEqual(
      WindowCameraMotion.getFlipSplit({ ...input, ease: "word" }),
      WindowCameraMotion.getFlipSplit(input),
    );
  });
});

test("a flip-split card never parts before its turn has ended", () => {
  const timings = [
    { durationInFrames: 20, split: { atFrame: 5, durationInFrames: 10 } },
    { durationInFrames: 20 },
    { split: { atFrame: 2 } },
  ];
  timings.forEach((timing) => {
    const poses = Array.from({ length: 60 }, (_, frame) => {
      return WindowCameraMotion.getFlipSplit({
        frame,
        at: 1,
        canvasWidth: canvas.width,
        ...timing,
      });
    });
    assert.ok(
      poses.every(({ rotateY, split }) => {
        return rotateY === 0 || split === 0;
      }),
      JSON.stringify(timing),
    );
    assert.equal(poses[59]?.split, 1, JSON.stringify(timing));
  });
});
