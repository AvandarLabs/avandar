import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  JOURNAL_RECEIPTS_ITEM,
  createJournalNeighbor,
  getJournalSlotDiagnostic,
  type JournalFramePose,
  type JournalReceiptSchedule,
  type JournalThemeMetrics,
} from "../JournalReceiptsTextGeometry";
import { OPEN_CUE } from "../journalTiming";
import { getJournalCopyObstaclesForPose } from "./getJournalObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../JournalReceipts.schema";

/** Shared theme, schedule, timeline, and active caption line boxes. */
export type JournalBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  schedule: readonly JournalReceiptSchedule[];
  timeline: readonly JournalFramePose[];
  metrics: Readonly<JournalThemeMetrics>;
  activeCaptionLineBoxes: readonly StockSlotLineBox[];
};

type CopyCaptionSpec = {
  field: keyof Input["copy"];
  x: number;
  y: number;
  width: number;
  maxLines: number;
  isVisible: (frame: number) => boolean;
};

const COPY_CAPTION_SPECS: readonly CopyCaptionSpec[] = [
  {
    field: "journal",
    x: 480,
    y: 56,
    width: 700,
    maxLines: 2,
    isVisible: () => {
      return true;
    },
  },
  {
    field: "disconnected",
    x: 480,
    y: 92,
    width: 700,
    maxLines: 2,
    isVisible: (frame) => {
      return frame < OPEN_CUE;
    },
  },
  {
    field: "reconnected",
    x: 480,
    y: 92,
    width: 700,
    maxLines: 2,
    isVisible: (frame) => {
      return frame >= OPEN_CUE;
    },
  },
  {
    field: "pending",
    x: 250,
    y: 132,
    width: 360,
    maxLines: 2,
    isVisible: () => {
      return true;
    },
  },
  {
    field: "acknowledged",
    x: 700,
    y: 132,
    width: 360,
    maxLines: 2,
    isVisible: () => {
      return true;
    },
  },
  {
    field: "receiptPocket",
    x: 800,
    y: 182,
    width: 260,
    maxLines: 3,
    isVisible: () => {
      return true;
    },
  },
  {
    field: "example",
    x: 480,
    y: 576,
    width: 700,
    maxLines: 2,
    isVisible: () => {
      return true;
    },
  },
];

/** Builds unfinalized base slots for all seven journal legend captions. */
export function getJournalBaseCopySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return COPY_CAPTION_SPECS.map((spec) => {
    return {
      ...getStockLabelSlot(
        theme,
        JOURNAL_RECEIPTS_ITEM,
        ["copy", spec.field],
        input.copy[spec.field],
        spec.x,
        spec.y,
        spec.width,
        14,
        spec.maxLines,
      ),
      anchor: "middle",
    };
  });
}

/** Collects line boxes for captions visible once tabs open (`frame >= 36`). */
export function getJournalPostOpenCaptionBoxes(
  baseCopySlots: readonly WrappedTextSlot[],
): StockSlotLineBox[] {
  return baseCopySlots
    .filter((_slot, index) => {
      return COPY_CAPTION_SPECS[index].isVisible(OPEN_CUE);
    })
    .flatMap(getStockSlotLineBounds);
}

/** Finalizes all seven journal legend caption slots against frame obstacles. */
export function getJournalCopySlots(
  context: Readonly<JournalBuildContext>,
  baseCopySlots: readonly WrappedTextSlot[],
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const diagnostic = getJournalSlotDiagnostic({
    theme,
    shapeNeighbor: createJournalNeighbor("journal.spine", "sketch.shape"),
    motionNeighbor: createJournalNeighbor(
      "journal.motion",
      "motion.travel.easing",
    ),
  });
  return baseCopySlots.map((baseSlot, index) => {
    const spec = COPY_CAPTION_SPECS[index];
    const obstacles = timeline
      .filter((pose) => {
        return spec.isVisible(pose.frame);
      })
      .flatMap((pose) => {
        return getJournalCopyObstaclesForPose(input, pose, metrics);
      });
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: {
          left: STOCK_TEXT_CANVAS.x,
          top: STOCK_TEXT_CANVAS.y,
          right: STOCK_TEXT_CANVAS.width,
          bottom: STOCK_TEXT_CANVAS.height,
        },
        obstacles,
      }),
      ...diagnostic,
    };
  });
}
