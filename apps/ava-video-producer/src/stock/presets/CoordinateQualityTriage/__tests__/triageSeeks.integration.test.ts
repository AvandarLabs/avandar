import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { METADATA } from "../CoordinateQualityTriage.metadata";
import { getLanding, TRIAGE_INPUTS, triageStage } from "./triageStage";

test("any order of frames in one mounted picture gives the same picture", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 45, 46, 52.25, 64, 77.75, 78, 86, 102, 118, 150, 179];
  const order = [...frames, ...[...frames].reverse(), 93.5, 47, 111, 60, 85.75];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = triageStage.makeElement({
      frame,
      input: TRIAGE_INPUTS.mixed,
    });
    assert.equal(
      await tree.draw(element),
      await tree.drawFresh(element),
      `f${frame}`,
    );
  }, Promise.resolve());
});

test("a changed input moves trays and keys in the same mounted picture", async (context) => {
  const tree = mountInDom(context);
  const { default: first, mixed, samePlace } = TRIAGE_INPUTS;
  await [first, mixed, samePlace, first].reduce<Promise<void>>(
    async (previous, input) => {
      await previous;
      const element = triageStage.makeElement({ frame: 150, input });
      assert.equal(await tree.draw(element), await tree.drawFresh(element));
    },
    Promise.resolve(),
  );
});

test("the described beats follow each other and name the landing of the first and last key", () => {
  const beats = METADATA.motionBeats;
  beats.slice(1).forEach(({ startFrame }, index) => {
    assert.equal(startFrame, beats[index].endFrame + 1);
  });
  assert.deepEqual([beats[0].startFrame, beats.at(-1)?.endFrame], [0, 179]);
  const landings = beats.find(({ startFrame, endFrame }) => {
    return startFrame <= getLanding(0) && endFrame >= getLanding(0);
  });
  assert.equal(landings?.startFrame, 72);
  assert.equal(landings?.endFrame, 119);
});
