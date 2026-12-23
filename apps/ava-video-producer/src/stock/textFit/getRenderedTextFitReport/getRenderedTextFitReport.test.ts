/** Coverage schedules and per-check measurement of rendered stock text fit. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { constant, makeBucketMap, makeMap, prop } from "@avandar/utils";
import { stockContracts } from "../../registry/stockContracts";
import {
  getRenderedTextFitReport,
  getTextFitFramesFromCoverage,
} from "./getRenderedTextFitReport";
import type { StockRequest } from "../../contracts/StockContract.types";
import type {
  StockTextLayoutResult,
  TextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitCollector } from "../textFit.types";

const REQUEST = {
  preset: "metric-counter",
  schemaVersion: 1,
} satisfies StockRequest;

/** Classic refuses this masked word as `word-overflow` on every frame. */
const OVERFLOW_REQUEST = {
  preset: "word-reveal",
  schemaVersion: 1,
  input: {
    ...stockContracts["word-reveal"].defaultInput,
    words: [{ word: "WWWWWW", accented: false }],
  },
} satisfies StockRequest;

/**
 * A slot the drawing reported, with the result object its report returned
 * and the frame it was drawn on.
 */
type ReportedSlot = {
  slot: TextSlot;
  result: StockTextLayoutResult;
  frame: number;
};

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

/**
 * Runs one all-frame check and returns every slot report in drawing order,
 * with the collector so a caller can report more slots to the same memo.
 */
function _getReportedSlots(request: StockRequest): {
  collector: TextFitCollector | undefined;
  reportedSlots: ReportedSlot[];
} {
  const reportedSlots: ReportedSlot[] = [];
  const collectors: TextFitCollector[] = [];
  getRenderedTextFitReport({
    request,
    frameCoverage: "all",
    onCollector: (collector) => {
      collectors.push(collector);
      const { report, setFrame } = collector;
      let frame = 0;
      collector.setFrame = (nextFrame) => {
        frame = nextFrame;
        setFrame(nextFrame);
      };
      collector.report = (slot) => {
        const result = report(slot);
        reportedSlots.push({ slot, result, frame });
        return result;
      };
    },
  });
  return { collector: collectors[0], reportedSlots };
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

test("one check measures each distinct slot once across its frames", () => {
  const { reportedSlots } = _getReportedSlots(REQUEST);
  const resultsPerSlot = [
    ...makeBucketMap(reportedSlots, {
      keyFn: ({ slot }) => {
        return JSON.stringify(slot);
      },
      valueKey: "result",
    }).values(),
  ];
  assert.ok(
    resultsPerSlot.some((results) => {
      return results.length > 1;
    }),
    "some slot is reported on more than one frame",
  );
  assert.deepEqual(
    resultsPerSlot.map((results) => {
      return new Set(results).size;
    }),
    resultsPerSlot.map(constant(1)),
  );
});

test("a repeated overflowing slot records its issue on every frame that draws it", () => {
  const { collector, reportedSlots } = _getReportedSlots(OVERFLOW_REQUEST);
  const failingFrames = [
    ...new Set(
      reportedSlots
        .filter(({ result }) => {
          return !result.ok;
        })
        .map(prop("frame")),
    ),
  ];
  assert.ok(collector);
  assert.ok(failingFrames.length > 1);
  assert.deepEqual(
    collector.getIssueFrames().get("words.0.word|word-overflow"),
    failingFrames,
  );
});

test("slots sharing a slot id but differing in text or in one number get distinct results", () => {
  const { collector, reportedSlots } = _getReportedSlots(REQUEST);
  const textResultsPerSlotId = [
    ...makeBucketMap(reportedSlots, {
      keyFn: ({ slot }) => {
        return slot.slotId;
      },
    }).values(),
  ].map((slotReports) => {
    return makeMap(slotReports, {
      keyFn: ({ slot }) => {
        return slot.text;
      },
      valueKey: "result",
    });
  });
  assert.ok(
    textResultsPerSlotId.some((resultsByText) => {
      return resultsByText.size > 1;
    }),
    "some slot id is drawn with more than one text",
  );
  textResultsPerSlotId.forEach((resultsByText) => {
    assert.equal(new Set(resultsByText.values()).size, resultsByText.size);
  });
  const first = reportedSlots[0];
  assert.ok(collector);
  assert.ok(first);
  const widerSlot = { ...first.slot, fontSize: first.slot.fontSize + 1 };
  assert.notStrictEqual(collector.report(widerSlot), first.result);
});
