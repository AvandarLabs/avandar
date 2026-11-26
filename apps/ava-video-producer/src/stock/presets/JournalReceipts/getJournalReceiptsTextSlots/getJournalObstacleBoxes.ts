import {
  JOURNAL_UNIT_HALF_STROKE,
  type JournalFramePose,
  type JournalThemeMetrics,
} from "../JournalReceiptsTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../JournalReceipts.schema";

type TabForegroundOptions = {
  input: Readonly<Input>;
  pose: Readonly<JournalFramePose>;
  entryIndex: number;
  captionLineBoxes: readonly StockSlotLineBox[];
};

type ReceiptForegroundOptions = {
  input: Readonly<Input>;
  pose: Readonly<JournalFramePose>;
  receiptIndex: number;
  captionLineBoxes: readonly StockSlotLineBox[];
};

const LEGEND_DOT_BOXES: readonly StockObstacleBox[] = [
  { xMin: 65, xMax: 75, yMin: 123, yMax: 133 },
  { xMin: 515, xMax: 525, yMin: 123, yMax: 133 },
];

/** Exact miter tip projection of the 4x6 serrated receipt notch (`1/2` px). */
const RECEIPT_NOTCH_RIGHT = 4.61;

/** Exact leftward SVG miter projection at the `(0, H)` acute receipt corner. */
const RECEIPT_CORNER_LEFT_OUTSET =
  (JOURNAL_UNIT_HALF_STROKE * (Math.hypot(4, 6) + 4)) / 6;

function _getFlapBaselineMiterOutset(rise: number, leg: number): number {
  const half = JOURNAL_UNIT_HALF_STROKE;
  if (rise <= 0) {
    return half;
  }
  const hypotenuse = Math.hypot(rise, leg);
  const sinHalfAngle = Math.sqrt((1 - leg / hypotenuse) / 2);
  if (sinHalfAngle < 0.25) {
    return half;
  }
  return (half * (hypotenuse + leg)) / rise;
}

function _getTabDimensions(foldDirection: Input["foldDirection"]): {
  width: number;
  height: number;
} {
  return foldDirection === "horizontal"
    ? { width: 150, height: 254 }
    : { width: 580, height: 62 };
}

function _getReceiptDimensions(foldDirection: Input["foldDirection"]): {
  width: number;
  height: number;
} {
  return foldDirection === "horizontal"
    ? { width: 150, height: 104 }
    : { width: 260, height: 62 };
}

function _shiftBoxes(
  boxes: readonly StockObstacleBox[],
  deltaX: number,
  deltaY: number,
): StockObstacleBox[] {
  return boxes.map((box) => {
    return {
      xMin: box.xMin - deltaX,
      xMax: box.xMax - deltaX,
      yMin: box.yMin - deltaY,
      yMax: box.yMax - deltaY,
    };
  });
}

function _getTabOuterBoxes(
  origin: Readonly<{ x: number; y: number }>,
  rise: number,
  foldDirection: Input["foldDirection"],
): StockObstacleBox[] {
  const { width, height } = _getTabDimensions(foldDirection);
  const half = JOURNAL_UNIT_HALF_STROKE;
  const miterOutset = _getFlapBaselineMiterOutset(
    rise,
    foldDirection === "horizontal" ? 12 : 10,
  );
  const flapBox: StockObstacleBox =
    foldDirection === "horizontal"
      ? {
          xMin: origin.x - miterOutset,
          xMax: origin.x + width + miterOutset,
          yMin: origin.y - rise - half,
          yMax: origin.y + half,
        }
      : {
          xMin: origin.x - rise - half,
          xMax: origin.x + half,
          yMin: origin.y - miterOutset,
          yMax: origin.y + height + miterOutset,
        };
  return [
    {
      xMin: origin.x - half,
      xMax: origin.x + width + half,
      yMin: origin.y - half,
      yMax: origin.y + height + half,
    },
    flapBox,
  ];
}

function _getReceiptOuterBox(
  origin: Readonly<{ x: number; y: number }>,
  foldDirection: Input["foldDirection"],
): StockObstacleBox {
  const { width, height } = _getReceiptDimensions(foldDirection);
  const half = JOURNAL_UNIT_HALF_STROKE;
  return {
    xMin: origin.x - RECEIPT_CORNER_LEFT_OUTSET,
    xMax: origin.x + width + half,
    yMin: origin.y - half,
    yMax: origin.y + height + half,
  };
}

/** Collects spine, pocket, dots, tabs, and mounted receipts for one pose. */
export function getJournalCopyObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<JournalFramePose>,
  metrics: Readonly<JournalThemeMetrics>,
): StockObstacleBox[] {
  const half = JOURNAL_UNIT_HALF_STROKE;
  const pocketLeft = input.foldDirection === "horizontal" ? 808 : 690;
  const pocketWidth = input.foldDirection === "horizontal" ? 144 : 262;
  const tabBoxes = pose.tabOrigins.flatMap((origin, index) => {
    return _getTabOuterBoxes(origin, pose.tabRises[index], input.foldDirection);
  });
  const receiptBoxes = pose.receipts
    .filter((receipt) => {
      return receipt.mounted;
    })
    .map((receipt) => {
      return _getReceiptOuterBox(receipt, input.foldDirection);
    });
  return [
    {
      xMin: 38,
      xMax: 808,
      yMin: 532 - metrics.spineHalf,
      yMax: 532 + metrics.spineHalf,
    },
    {
      xMin: pocketLeft - half,
      xMax: pocketLeft + pocketWidth + half,
      yMin: 224 - half,
      yMax: 480 + half,
    },
    ...LEGEND_DOT_BOXES,
    ...tabBoxes,
    ...receiptBoxes,
  ];
}

/** Collects tab-local obstacles painted after one journal entry's text. */
export function getJournalTabForegroundObstacles(
  options: Readonly<TabForegroundOptions>,
): StockObstacleBox[] {
  const { input, pose, entryIndex, captionLineBoxes } = options;
  const origin = pose.tabOrigins[entryIndex];
  const { width, height } = _getTabDimensions(input.foldDirection);
  const localDot: StockObstacleBox = {
    xMin: width - 15,
    xMax: width - 9,
    yMin: height - 15,
    yMax: height - 9,
  };
  const laterTabs = pose.tabOrigins.flatMap((candidate, candidateIndex) => {
    return candidateIndex > entryIndex
      ? _getTabOuterBoxes(
          candidate,
          pose.tabRises[candidateIndex],
          input.foldDirection,
        )
      : [];
  });
  const mountedReceipts = pose.receipts
    .filter((receipt) => {
      return receipt.mounted;
    })
    .map((receipt) => {
      return _getReceiptOuterBox(receipt, input.foldDirection);
    });
  return [
    localDot,
    ..._shiftBoxes(
      [...laterTabs, ...mountedReceipts, ...captionLineBoxes],
      origin.x,
      origin.y,
    ),
  ];
}

/** Collects receipt-local obstacles painted after one receipt's text. */
export function getJournalReceiptForegroundObstacles(
  options: Readonly<ReceiptForegroundOptions>,
): StockObstacleBox[] {
  const { input, pose, receiptIndex, captionLineBoxes } = options;
  const ownReceipt = pose.receipts[receiptIndex];
  if (!ownReceipt.mounted) {
    return [];
  }
  const { height } = _getReceiptDimensions(input.foldDirection);
  const half = JOURNAL_UNIT_HALF_STROKE;
  const localNotch: StockObstacleBox = {
    xMin: 0,
    xMax: RECEIPT_NOTCH_RIGHT,
    yMin: height - 12 - half,
    yMax: height + half,
  };
  const laterReceipts = pose.receipts
    .filter((candidate, candidateIndex) => {
      return candidate.mounted && candidateIndex > receiptIndex;
    })
    .map((candidate) => {
      return _getReceiptOuterBox(candidate, input.foldDirection);
    });
  return [
    localNotch,
    ..._shiftBoxes(
      [...laterReceipts, ...captionLineBoxes],
      ownReceipt.x,
      ownReceipt.y,
    ),
  ];
}
