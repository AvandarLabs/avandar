import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import type {
  StockTextLayout,
  StockTextLayoutResult,
  TextSlot,
  TextSlotIssue,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitCollector } from "../textFit.types";

type RecordSlot = (slot: TextSlot) => StockTextLayoutResult;

type RecorderOptions = {
  layouts: Map<string, StockTextLayout>;
  issues: Map<string, TextSlotIssue>;
  issueFrames: Map<string, number[]>;
  getFrame: () => number;
  measure: RecordSlot;
};

type CollectorOptions = {
  item: string;
  record: RecordSlot;
  issueFrames: ReadonlyMap<string, readonly number[]>;
  setFrame: TextFitCollector["setFrame"];
  toReport: TextFitCollector["toReport"];
};

function _createRecorder({
  layouts,
  issues,
  issueFrames,
  getFrame,
  measure,
}: Readonly<RecorderOptions>): RecordSlot {
  const record = (slot: TextSlot): StockTextLayoutResult => {
    const result = measure(slot);
    if (result.ok) {
      if (!layouts.has(slot.slotId)) {
        layouts.set(slot.slotId, result.value);
      }
      return result;
    }
    result.issues.forEach((issue) => {
      const key = `${issue.slotId}|${issue.reason}`;
      const frames = issueFrames.get(key) ?? [];
      if (!frames.includes(getFrame())) {
        issueFrames.set(key, [...frames, getFrame()]);
      }
      issues.set(`${key}|${issue.field ?? ""}`, issue);
    });
    return result;
  };
  return record;
}

function _createCollector({
  item,
  record,
  issueFrames,
  setFrame,
  toReport,
}: Readonly<CollectorOptions>): TextFitCollector {
  const collector: TextFitCollector = {
    item,
    setFrame,
    report: record,
    getIssueFrames: () => {
      return issueFrames;
    },
    toReport,
  };
  return collector;
}

/**
 * Creates a collector that measures each reported slot with the same engine
 * the declared-slot preflight uses and keeps one layout and one issue per
 * slot, however many frames report it.
 */
export function createTextFitCollector(
  item: string,
  measure: RecordSlot = getStockTextLayoutFromSlot,
): TextFitCollector {
  const layouts = new Map<string, StockTextLayout>();
  const issues = new Map<string, TextSlotIssue>();
  const issueFrames = new Map<string, number[]>();
  let frame = 0;
  const record = _createRecorder({
    layouts,
    issues,
    issueFrames,
    measure,
    getFrame: () => {
      return frame;
    },
  });
  return _createCollector({
    item,
    record,
    issueFrames,
    setFrame: (nextFrame) => {
      frame = nextFrame;
    },
    toReport: (revision) => {
      return {
        item,
        revision,
        ok: issues.size === 0,
        layouts: Object.fromEntries(layouts),
        issues: [...issues.values()],
      };
    },
  });
}
