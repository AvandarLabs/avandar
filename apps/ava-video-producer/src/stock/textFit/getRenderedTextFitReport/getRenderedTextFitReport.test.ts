/** Coverage schedules and per-check measurement of rendered stock text fit. */
import assert from "node:assert/strict";
import { test } from "node:test";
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

type SlotReports = {
  reports: number;
  results: Set<StockTextLayoutResult>;
};

/** A slot the drawing reported, with the result object its report returned. */
type ReportedSlot = {
  slot: TextSlot;
  result: StockTextLayoutResult;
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
 * Runs one all-frame check and returns, for each distinct slot the drawing
 * reported, how often it was reported and every result object handed back.
 */
function _getReportsBySlot(request: StockRequest): SlotReports[] {
  const reportsBySlot = new Map<string, SlotReports>();
  getRenderedTextFitReport({
    request,
    frameCoverage: "all",
    onCollector: (collector) => {
      const report = collector.report;
      collector.report = (slot) => {
        const result = report(slot);
        const key = JSON.stringify(slot);
        const known = reportsBySlot.get(key);
        reportsBySlot.set(key, {
          reports: (known?.reports ?? 0) + 1,
          results: new Set([...(known?.results ?? []), result]),
        });
        return result;
      };
    },
  });
  return [...reportsBySlot.values()];
}

/**
 * Runs one all-frame check and returns its collector with the frames on
 * which the drawing reported a failing slot.
 */
function _getFailingFrames(request: StockRequest): {
  collector: TextFitCollector | undefined;
  failingFrames: number[];
} {
  const failingFrames: number[] = [];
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
        if (!result.ok && !failingFrames.includes(frame)) {
          failingFrames.push(frame);
        }
        return result;
      };
    },
  });
  return { collector: collectors[0], failingFrames };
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
      const report = collector.report;
      collector.report = (slot) => {
        const result = report(slot);
        reportedSlots.push({ slot, result });
        return result;
      };
    },
  });
  return { collector: collectors[0], reportedSlots };
}

/**
 * Groups each result by slot id, then by text. The first result seen for a
 * text is kept.
 */
function _getResultsByTextBySlotId(
  reportedSlots: readonly ReportedSlot[],
): Map<string, Map<string, StockTextLayoutResult>> {
  const resultsByTextBySlotId = new Map<
    string,
    Map<string, StockTextLayoutResult>
  >();
  reportedSlots.forEach(({ slot, result }) => {
    const resultsByText =
      resultsByTextBySlotId.get(slot.slotId) ??
      new Map<string, StockTextLayoutResult>();
    if (!resultsByText.has(slot.text)) {
      resultsByText.set(slot.text, result);
    }
    resultsByTextBySlotId.set(slot.slotId, resultsByText);
  });
  return resultsByTextBySlotId;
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
  const slots = _getReportsBySlot(REQUEST);
  assert.ok(
    slots.some((slot) => {
      return slot.reports > 1;
    }),
    "some slot is reported on more than one frame",
  );
  assert.deepEqual(
    slots.map((slot) => {
      return slot.results.size;
    }),
    slots.map(() => {
      return 1;
    }),
  );
});

test("a repeated overflowing slot records its issue on every frame that draws it", () => {
  const { collector, failingFrames } = _getFailingFrames(OVERFLOW_REQUEST);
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
    ..._getResultsByTextBySlotId(reportedSlots).values(),
  ];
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
