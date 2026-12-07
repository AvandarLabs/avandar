/** Coverage schedules for rendered stock text fit. */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getRenderedTextFitReport,
  getTextFitFramesFromCoverage,
} from "./getRenderedTextFitReport";
import type { StockRequest } from "../../contracts/StockContract.types";

const REQUEST = {
  preset: "metric-counter",
  schemaVersion: 1,
} satisfies StockRequest;

function _getRenderedFrames(
  frameCoverage: "sampled" | "all" | undefined,
): number[] {
  const frames: number[] = [];
  getRenderedTextFitReport({
    request: REQUEST,
    frameCoverage,
    onCollector: (collector) => {
      const setFrame = collector.setFrame;
      collector.setFrame = (frame) => {
        frames.push(frame);
        setFrame(frame);
      };
    },
  });
  return frames;
}

test("sampled coverage is the default nineteen frames", () => {
  const expected = [
    ...Array.from({ length: 18 }, (_, frame) => {
      return frame * 10;
    }),
    179,
  ];
  assert.deepEqual(
    getTextFitFramesFromCoverage({ frameCoverage: "sampled", loopFrames: 180 }),
    expected,
  );
  assert.deepEqual(_getRenderedFrames(undefined), expected);
});

test("all coverage renders every frame of the loop once, in order", () => {
  const expected = Array.from({ length: 180 }, (_, frame) => {
    return frame;
  });
  assert.deepEqual(
    getTextFitFramesFromCoverage({ frameCoverage: "all", loopFrames: 180 }),
    expected,
  );
  assert.deepEqual(_getRenderedFrames("all"), expected);
});
