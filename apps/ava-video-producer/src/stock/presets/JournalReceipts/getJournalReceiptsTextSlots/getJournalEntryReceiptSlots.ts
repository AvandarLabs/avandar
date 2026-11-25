import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  JOURNAL_RECEIPTS_ITEM,
  JOURNAL_UNIT_HALF_STROKE,
  createJournalNeighbor,
  getJournalSlotDiagnostic,
  type JournalReceiptSchedule,
} from "../JournalReceiptsTextGeometry";
import { LABELS_CUE } from "../journalTiming";
import {
  getJournalReceiptForegroundObstacles,
  getJournalTabForegroundObstacles,
} from "./getJournalObstacleBoxes";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { JournalBuildContext } from "./getJournalCopySlots";

type FinalizeLocalSlotsOptions = {
  baseSlots: readonly WrappedTextSlot[];
  container: Readonly<StockTextRectangle>;
  obstacles: readonly StockObstacleBox[];
  diagnostic: ReturnType<typeof getJournalSlotDiagnostic>;
};

function _getLocalCanvasContainer(
  width: number,
  height: number,
  origins: ReadonlyArray<{ x: number; y: number }>,
): StockTextRectangle {
  const half = JOURNAL_UNIT_HALF_STROKE;
  const innerRect: StockTextRectangle = {
    x: half,
    y: half,
    width: width - half * 2,
    height: height - half * 2,
  };
  return origins.reduce<StockTextRectangle>((current, origin) => {
    return getIntersectedStockBounds(current, {
      x: STOCK_TEXT_CANVAS.x - origin.x,
      y: STOCK_TEXT_CANVAS.y - origin.y,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, innerRect);
}

function _finalizeLocalSlots(
  options: Readonly<FinalizeLocalSlotsOptions>,
): WrappedTextSlot[] {
  const { baseSlots, container, obstacles, diagnostic } = options;
  return baseSlots.map((baseSlot) => {
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: {
          left: container.x,
          top: container.y,
          right: container.x + container.width,
          bottom: container.y + container.height,
        },
        obstacles,
      }),
      ...diagnostic,
    };
  });
}

function _buildEntryBaseSlots(
  context: Readonly<JournalBuildContext>,
  entryIndex: number,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const entry = input.entries[entryIndex];
  const isHorizontal = input.foldDirection === "horizontal";
  return [
    getStockLabelSlot(
      theme,
      JOURNAL_RECEIPTS_ITEM,
      ["entries", entryIndex, "label"],
      entry.label,
      10,
      isHorizontal ? 26 : 20,
      isHorizontal ? 134 : 222,
      14,
      isHorizontal ? 4 : 3,
    ),
    ...(input.showIdentifiers
      ? [
          getStockLabelSlot(
            theme,
            JOURNAL_RECEIPTS_ITEM,
            ["entries", entryIndex, "id"],
            entry.id,
            isHorizontal ? 10 : 240,
            isHorizontal ? 116 : 20,
            isHorizontal ? 130 : 68,
            12,
            isHorizontal ? 2 : 3,
          ),
        ]
      : []),
  ];
}

function _buildReceiptBaseSlots(
  context: Readonly<JournalBuildContext>,
  item: Readonly<JournalReceiptSchedule>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const receipt = input.receipts[item.receiptIndex];
  const isHorizontal = input.foldDirection === "horizontal";
  const textWidth = (isHorizontal ? 150 : 260) - 20;
  return [
    getStockLabelSlot(
      theme,
      JOURNAL_RECEIPTS_ITEM,
      ["receipts", item.receiptIndex, "label"],
      receipt.label,
      10,
      18,
      textWidth,
      12,
      isHorizontal ? 4 : 2,
    ),
    ...(input.showIdentifiers
      ? [
          getStockLabelSlot(
            theme,
            JOURNAL_RECEIPTS_ITEM,
            ["receipts", item.receiptIndex, "entryId"],
            receipt.entryId,
            10,
            isHorizontal ? 84 : 46,
            textWidth,
            12,
            2,
          ),
        ]
      : []),
  ];
}

/** Declares all journal tab entry label and optional identifier text slots. */
export function getJournalEntrySlots(
  context: Readonly<JournalBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, activeCaptionLineBoxes } = context;
  const isHorizontal = input.foldDirection === "horizontal";
  const tabWidth = isHorizontal ? 150 : 580;
  const tabHeight = isHorizontal ? 254 : 62;
  const labelFrames = timeline.filter((pose) => {
    return pose.frame >= LABELS_CUE;
  });
  const diagnostic = getJournalSlotDiagnostic({
    theme,
    shapeNeighbor: createJournalNeighbor("journal.foldFace", "sketch.shape"),
    motionNeighbor: createJournalNeighbor(
      "journal.motion",
      "motion.travel.easing",
    ),
  });
  return input.entries.flatMap((_entry, entryIndex) => {
    const container = _getLocalCanvasContainer(
      tabWidth,
      tabHeight,
      labelFrames.map((pose) => {
        return pose.tabOrigins[entryIndex];
      }),
    );
    const obstacles = labelFrames.flatMap((pose) => {
      return getJournalTabForegroundObstacles({
        input,
        pose,
        entryIndex,
        captionLineBoxes: activeCaptionLineBoxes,
      });
    });
    return _finalizeLocalSlots({
      baseSlots: _buildEntryBaseSlots(context, entryIndex),
      container,
      obstacles,
      diagnostic,
    });
  });
}

function _buildMountedReceiptSlots(
  context: Readonly<JournalBuildContext>,
  item: Readonly<JournalReceiptSchedule>,
  diagnostic: ReturnType<typeof getJournalSlotDiagnostic>,
): WrappedTextSlot[] {
  const { input, timeline, activeCaptionLineBoxes } = context;
  const isHorizontal = input.foldDirection === "horizontal";
  const receiptWidth = isHorizontal ? 150 : 260;
  const receiptHeight = isHorizontal ? 104 : 62;
  const mountedFrames = timeline.filter((pose) => {
    return pose.receipts[item.receiptIndex].mounted;
  });
  const container = _getLocalCanvasContainer(
    receiptWidth,
    receiptHeight,
    mountedFrames.map((pose) => {
      return pose.receipts[item.receiptIndex];
    }),
  );
  const obstacles = mountedFrames.flatMap((pose) => {
    return getJournalReceiptForegroundObstacles({
      input,
      pose,
      receiptIndex: item.receiptIndex,
      captionLineBoxes: activeCaptionLineBoxes,
    });
  });
  return _finalizeLocalSlots({
    baseSlots: _buildReceiptBaseSlots(context, item),
    container,
    obstacles,
    diagnostic,
  });
}

/** Declares mounted receipt label and optional identifier text slots. */
export function getJournalReceiptSlots(
  context: Readonly<JournalBuildContext>,
): WrappedTextSlot[] {
  const diagnostic = getJournalSlotDiagnostic({
    theme: context.theme,
    shapeNeighbor: createJournalNeighbor("receipt.face", "sketch.shape"),
    motionNeighbor: createJournalNeighbor(
      "receipt.travel",
      "motion.travel.easing",
    ),
  });
  return context.schedule
    .filter((item) => {
      return item.isMountedInLoop;
    })
    .flatMap((item) => {
      return _buildMountedReceiptSlots(context, item, diagnostic);
    });
}
