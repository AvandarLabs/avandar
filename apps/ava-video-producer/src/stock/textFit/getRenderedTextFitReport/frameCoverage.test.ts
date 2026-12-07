import assert from "node:assert/strict";
import { test } from "node:test";
import { buildRenderedFitCacheKey } from "../getStockFitFromParsedRequest";
import {
  DEFAULT_TEXT_FIT_FRAMES,
  getRenderedTextFitReport,
  getTextFitFramesFromCoverage,
} from "./getRenderedTextFitReport";
import type { StockRequest } from "../../contracts/StockContract.types";

const REQUEST = { preset: "metric-counter", schemaVersion: 1 } as StockRequest;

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
  assert.deepEqual(
    getTextFitFramesFromCoverage({ frameCoverage: "sampled", loopFrames: 180 }),
    DEFAULT_TEXT_FIT_FRAMES,
  );
  assert.deepEqual(_getRenderedFrames(undefined), [...DEFAULT_TEXT_FIT_FRAMES]);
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

test("a sampled result is never served to a request for every frame", () => {
  assert.notEqual(
    buildRenderedFitCacheKey({ request: REQUEST, frameCoverage: "sampled" }),
    buildRenderedFitCacheKey({ request: REQUEST, frameCoverage: "all" }),
  );
  assert.equal(
    buildRenderedFitCacheKey({ request: REQUEST, frameCoverage: undefined }),
    buildRenderedFitCacheKey({ request: REQUEST, frameCoverage: "sampled" }),
  );
});
