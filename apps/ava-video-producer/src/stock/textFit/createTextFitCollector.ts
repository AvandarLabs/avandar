import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import type {
  StockTextLayout,
  TextSlot,
  TextSlotIssue,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitCollector } from "./textFit.types";

/**
 * Creates a collector that measures each reported slot with the same engine
 * the declared-slot preflight uses and keeps one layout and one issue per
 * slot, however many frames report it.
 */
export function createTextFitCollector({
  item,
}: Readonly<{ item: string }>): TextFitCollector {
  const layouts = new Map<string, StockTextLayout>();
  const issues = new Map<string, TextSlotIssue>();
  const issueFrames = new Map<string, number[]>();
  let frame = 0;
  return {
    item,
    setFrame: (nextFrame) => {
      frame = nextFrame;
    },
    report: (slot: TextSlot) => {
      const result = getStockTextLayoutFromSlot(slot);
      if (result.ok) {
        if (!layouts.has(slot.slotId)) {
          layouts.set(slot.slotId, result.value);
        }
        return result;
      }
      result.issues.forEach((issue) => {
        const key = `${issue.slotId}|${issue.reason}`;
        const frames = issueFrames.get(key) ?? [];
        if (!frames.includes(frame)) {
          issueFrames.set(key, [...frames, frame]);
        }
        if (!issues.has(`${key}|${issue.field ?? ""}`)) {
          issues.set(`${key}|${issue.field ?? ""}`, issue);
        }
      });
      return result;
    },
    getIssueFrames: () => {
      return issueFrames;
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
  };
}
