import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getReactErrors } from "../../../../../tests/helpers/getReactErrors/getReactErrors";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { dataPipelineChangedInput } from "../../../presets/DataPipeline/DataPipeline.fixtures";
import { makeInput, readPipeline, summarize } from "./pipelineDrawing";
import { makeStockElement } from "./stockDrawing";

test("a shorter pipeline is centered with its rail and both words", () => {
  [1, 2, 3, 4].forEach((count) => {
    const drawing = readPipeline(150, makeInput(count));
    const cards = drawing.all("[data-pipeline-stage]").map((stage) => {
      return drawing.ink(stage)!;
    });
    const [left, right] = [cards[0].left, cards.at(-1)!.right];
    assert.ok(Math.abs(left + right - 960) < 0.01, `${count} cards`);
    const rail = drawing.all("[data-pipeline-meter] rect")[0];
    assert.equal(Number(rail.getAttribute("x")), 480 - (count * 110 - 24));
    const [input, output] = ["INPUT", "OUTPUT"].map((word) => {
      return drawing.all("text").find(propEq("textContent", word))!;
    });
    assert.equal(input.getAttribute("x"), rail.getAttribute("x"));
    assert.equal(
      Number(output.getAttribute("x")),
      Number(rail.getAttribute("x")) + Number(rail.getAttribute("width")),
    );
  });
});

test("without the meter no bar is painted and the stages keep their frames", () => {
  const input = dataPipelineChangedInput;
  [79, 85, 121, 150].forEach((frame) => {
    const { phases, meter } = summarize(readPipeline(frame, input));
    const withMeter = summarize(
      readPipeline(frame, { ...input, showProgress: true }),
    );
    assert.equal(meter, undefined);
    assert.equal(phases, withMeter.phases);
  });
  const rects = readPipeline(150, input)
    .all("rect")
    .filter((rect) => {
      return rect.getAttribute("y") === "464";
    });
  assert.equal(rects.length, 0);
});

test("stages that share a name stay two stages", () => {
  const stage = { label: "Review", detail: "Checks" };
  const input = makeInput(3, { stages: [stage, stage, stage] });
  const errors = getReactErrors(() => {
    const { phases } = summarize(readPipeline(70, input));
    assert.equal(phases, "cpp");
  });
  assert.deepEqual(errors, []);
  assert.equal(readPipeline(150, input).all("[data-stage-check]").length, 3);
});

test("seeking one mounted pipeline draws what a fresh one draws", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 43, 58, 61.25, 64, 90, 106, 121, 124, 150, 179];
  const shuffled = [106, 0, 150, 61.25, 179, 58, 124, 43, 90, 121, 64];
  const orders = [frames, [...frames].reverse(), shuffled];
  for (const frame of orders.flat()) {
    const element = makeStockElement({
      request: { preset: "data-pipeline" },
      frame,
    });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }
});
