import { prop } from "@avandar/utils";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getBoundsClearedOfObstacles } from "../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../primitives/getStockSlotLineBounds";
import {
  getStockTextPaint,
  STOCK_TEXT_CANVAS,
} from "../../primitives/stockTextSlots";
import type {
  StockTextLayout,
  StockTextLayoutResult,
  TextSlot,
  TextSlotIssue,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { TextFitCollector } from "../textFit.types";

type PaintedSlot = { slot: TextSlot; order: number };
type PaintedObstacle = { box: StockObstacleBox; order: number };
type RecordSlot = (slot: TextSlot) => StockTextLayoutResult;
type PaintQueue = ReturnType<typeof _createPaintQueue>;

type ClearedSlotOptions = {
  slot: TextSlot;
  obstacles: readonly StockObstacleBox[];
};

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
  queue: PaintQueue;
  issueFrames: ReadonlyMap<string, readonly number[]>;
  setFrame: TextFitCollector["setFrame"];
  toReport: TextFitCollector["toReport"];
};

function _getBands(slot: TextSlot): readonly StockObstacleBox[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

function _getClearedSlot({
  slot,
  obstacles,
}: Readonly<ClearedSlotOptions>): TextSlot {
  const base = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const cleared = getBoundsClearedOfObstacles({
    bands: _getBands(slot),
    initial: {
      left: base.x,
      top: base.y,
      right: base.x + base.width,
      bottom: base.y + base.height,
    },
    obstacles,
  });
  return {
    ...slot,
    ...(slot.policy === "single-line" ? { width: cleared.width } : {}),
    availableBounds: cleared,
  };
}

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

function _createPaintQueue(record: RecordSlot) {
  let order = 0;
  let painted: PaintedSlot[] = [];
  let obstacles: PaintedObstacle[] = [];
  const flush = (): void => {
    painted.forEach((entry) => {
      const later = obstacles
        .filter((obstacle) => {
          return obstacle.order > entry.order;
        })
        .map(prop("box"));
      if (later.length) {
        record(_getClearedSlot({ slot: entry.slot, obstacles: later }));
      }
    });
    painted = [];
    obstacles = [];
    order = 0;
  };
  const acceptObstacle = (box: StockObstacleBox): void => {
    obstacles.push({ box, order: order++ });
  };
  const paint = (slot: TextSlot): void => {
    painted.push({ slot, order: order++ });
  };
  return { flush, acceptObstacle, paint };
}

function _createCollector({
  item,
  record,
  queue,
  issueFrames,
  setFrame,
  toReport,
}: Readonly<CollectorOptions>): TextFitCollector {
  const collector: TextFitCollector = {
    item,
    setFrame,
    reportObstacle: () => {
      return undefined;
    },
    withObstacles: () => {
      return { ...collector, reportObstacle: queue.acceptObstacle };
    },
    report: (slot, options) => {
      if (options?.clearsObstacles !== false) {
        queue.paint(slot);
      }
      return record(slot);
    },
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
 * slot, however many frames report it. Paint order within a frame decides
 * which obstacles a slot must clear.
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
  const queue = _createPaintQueue(record);
  return _createCollector({
    item,
    record,
    queue,
    issueFrames,
    setFrame: (nextFrame) => {
      queue.flush();
      frame = nextFrame;
    },
    toReport: (revision) => {
      queue.flush();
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
