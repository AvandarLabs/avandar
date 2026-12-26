import assert from "node:assert/strict";
import test from "node:test";
import { makeInput, readPipeline, summarize } from "./pipelineDrawing";
import {
  getQuarterFrames,
  type InkBox,
  type StockDrawing,
} from "./stockDrawing";
import type { DataPipelineInput } from "../../../presets/DataPipeline/DataPipeline.schema";

const SCHEDULES = [
  { count: 1, commits: [72] },
  { count: 2, commits: [79, 121] },
  { count: 3, commits: [65, 93, 121] },
  { count: 4, commits: [58, 79, 100, 121] },
] as const;

function _getCard(
  options: Readonly<{ drawing: StockDrawing; stage: number }>,
): InkBox {
  const { drawing, stage } = options;
  return drawing.ink(drawing.all(`[data-pipeline-stage="${stage}"] rect`)[0])!;
}

function _getDot(drawing: Readonly<StockDrawing>): InkBox {
  const dot = drawing.all("[data-pipeline-marker] circle").at(-1)!;
  assert.equal(drawing.opacity(dot), 1);
  return drawing.ink(dot)!;
}

/** Follows one marker from the card it leaves to the card it reaches. */
function _assertHandover({
  input,
  index,
  commit,
}: Readonly<{
  input: DataPipelineInput;
  index: number;
  commit: number;
}>): void {
  const [departure, contact] = [commit + 1, commit + 6];
  const nextStage = index + 1;
  const early = readPipeline(departure - 0.25, input);
  assert.deepEqual(summarize(early).markers, []);
  const leaving = readPipeline(departure, input);
  assert.deepEqual(summarize(leaving).markers, [`${index}`]);
  const left = _getCard({ drawing: leaving, stage: index });
  assert.ok(Math.abs(_getDot(leaving).left - left.right) <= 1);
  const last = readPipeline(contact - 0.25, input);
  const ahead = _getCard({ drawing: last, stage: nextStage });
  assert.ok(ahead.left - _getDot(last).right > 0.1);
  assert.doesNotMatch(summarize(last).phases, /a/u);
  const seated = readPipeline(contact, input);
  const reached = _getCard({ drawing: seated, stage: nextStage });
  const distance = reached.left - _getDot(seated).right;
  assert.ok(distance >= -0.001 && distance <= 1, `${distance}`);
  assert.equal(summarize(seated).phases.charAt(nextStage), "a");
  assert.deepEqual(summarize(readPipeline(contact + 4, input)).markers, []);
}

SCHEDULES.forEach(({ count, commits }) => {
  test(`${count} stages commit their check and the meter on one frame`, () => {
    const input = makeInput(count);
    commits.forEach((commit, index) => {
      const before = summarize(readPipeline(commit - 0.25, input));
      const at = summarize(readPipeline(commit, input));
      const rest = "p".repeat(count - index - 1);
      assert.deepEqual(
        [before.phases, before.numChecks, before.meter],
        [`${"c".repeat(index)}a${rest}`, index, `${index}/${count}`],
        `before f${commit}`,
      );
      assert.deepEqual(
        [at.phases, at.numChecks, at.meter],
        [`${"c".repeat(index + 1)}${rest}`, index + 1, `${index + 1}/${count}`],
        `at f${commit}`,
      );
    });
    assert.match(summarize(readPipeline(43.75, input)).phases, /^p+$/u);
    assert.match(summarize(readPipeline(44, input)).phases, /^ap*$/u);
  });

  test(`${count} stages hand over once per gap, in contact on the last frame`, () => {
    const input = makeInput(count);
    assert.equal(
      readPipeline(150, input).all("[data-pipeline-connector]").length,
      count - 1,
    );
    commits.slice(0, -1).forEach((commit, index) => {
      _assertHandover({ input, index, commit });
    });
  });
});

test("one stage works at a time and the meter always counts the checks", () => {
  SCHEDULES.forEach(({ count, commits }) => {
    const input = makeInput(count);
    // Between these windows the pure schedule holds one state.
    const frames = commits.flatMap((commit) => {
      return getQuarterFrames(commit - 1, commit + 7);
    });
    frames.forEach((frame) => {
      const drawing = readPipeline(frame, input);
      const { phases, numChecks, meter, markers } = summarize(drawing);
      const label = `${count} stages at f${frame}`;
      assert.match(phases, /^c*a?p*$/u, label);
      assert.equal(meter, `${numChecks}/${count}`, label);
      assert.ok(markers.length <= 1, label);
      const bars = drawing.all("[data-pipeline-meter] rect").map((bar) => {
        return Number(bar.getAttribute("width"));
      });
      assert.equal(
        bars[1] ?? 0,
        (bars[0] * numChecks) / count,
        `${label}: bar`,
      );
      const rings = drawing.all('[data-pipeline-active-ring="active"]');
      assert.equal(rings.length, Number(phases.includes("a")), label);
      rings.forEach((ring) => {
        assert.equal(drawing.opacity(ring), 1, label);
      });
    });
  });
});

test("the approved states of the default hold on their frames", () => {
  const expected: ReadonlyArray<readonly [number, string, string, string[]]> = [
    [96, "ccap", "2/4", []],
    [100, "cccp", "3/4", []],
    [106, "ccca", "3/4", ["2"]],
    [110, "ccca", "3/4", []],
    [121, "cccc", "4/4", []],
    // The frames a film shows the preset at.
    [60.45, "cppp", "1/4", ["0"]],
    [79.15, "ccpp", "2/4", []],
    [80.85, "ccpp", "2/4", ["1"]],
    [99.55, "ccap", "2/4", []],
    [127.6, "cccc", "4/4", []],
    [150, "cccc", "4/4", []],
  ];
  expected.forEach(([frame, phases, meter, markers]) => {
    const summary = summarize(readPipeline(frame));
    assert.deepEqual(
      [summary.phases, summary.meter, summary.markers],
      [phases, meter, markers],
      `f${frame}`,
    );
  });
});
