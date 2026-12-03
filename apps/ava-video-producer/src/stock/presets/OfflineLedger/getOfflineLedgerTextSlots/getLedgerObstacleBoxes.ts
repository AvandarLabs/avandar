import {
  LEDGER_UNIT_HALF_STROKE,
  type LedgerFramePose,
  type LedgerThemeMetrics,
} from "../OfflineLedgerTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../OfflineLedger.schema";

/** Normal outset for the 45-degree 1 px offline slash (`0.5 / sqrt(2)`). */
const SLASH_NORMAL_OUTSET = 0.5 / Math.SQRT2;

/** Tangent-normal factors for the quadratic connection arc (`dx=10, dy=16`). */
const ARC_NORMAL_X = 16 / Math.hypot(10, 16);
const ARC_NORMAL_Y = 10 / Math.hypot(10, 16);

const NOTEBOOK_RING_YS = [124, 160, 196, 232, 268, 304] as const;

function _getNotebookRingBoxes(): StockObstacleBox[] {
  const half = LEDGER_UNIT_HALF_STROKE;
  return [
    { xMin: 178 - half, xMax: 178 + half, yMin: 108, yMax: 490 },
    ...NOTEBOOK_RING_YS.map((ringY) => {
      return { xMin: 168, xMax: 188, yMin: ringY - half, yMax: ringY + half };
    }),
  ];
}

function _getConnectionBoxes(
  pose: Readonly<LedgerFramePose>,
  casingHalf: number,
): StockObstacleBox[] {
  const conn = pose.connection;
  const arcBox: StockObstacleBox[] =
    conn > 0
      ? [
          {
            xMin: 748 - 10 * conn - ARC_NORMAL_X * casingHalf,
            xMax: 748 + 10 * conn + ARC_NORMAL_X * casingHalf,
            yMin: 124 - 8 * conn - casingHalf,
            yMax: 124 + ARC_NORMAL_Y * casingHalf,
          },
        ]
      : [];
  const slashBox: StockObstacleBox[] = pose.isOnline
    ? []
    : [
        {
          xMin: 740 - SLASH_NORMAL_OUTSET,
          xMax: 756 + SLASH_NORMAL_OUTSET,
          yMin: 122 - SLASH_NORMAL_OUTSET,
          yMax: 138 + SLASH_NORMAL_OUTSET,
        },
      ];
  return [
    ...arcBox,
    { xMin: 745, xMax: 751, yMin: 127, yMax: 133 },
    ...slashBox,
  ];
}

function _getStorageAndImpressionBoxes(
  pose: Readonly<LedgerFramePose>,
  casingHalf: number,
): StockObstacleBox[] {
  const half = LEDGER_UNIT_HALF_STROKE;
  const impressionBoxes = pose.impressions.flatMap((impression, index) => {
    if (!impression.mounted) {
      return [];
    }
    const left = 220 + index * 136;
    return [
      {
        xMin: left - half,
        xMax: left + 112 + half,
        yMin: Math.min(impression.y - half, impression.y + 8 - casingHalf),
        yMax: Math.max(
          impression.y + 22 + half,
          impression.y + 14 + casingHalf,
        ),
      },
    ];
  });
  return [
    { xMin: 194 - half, xMax: 766 + half, yMin: 430 - half, yMax: 482 + half },
    ...impressionBoxes,
  ];
}

/** Collects casing, laptop base, rings, and storage obstacles at `pose`. */
export function getLedgerOuterCopyObstacles(
  input: Readonly<Input>,
  pose: Readonly<LedgerFramePose>,
  metrics: Readonly<LedgerThemeMetrics>,
): StockObstacleBox[] {
  const half = LEDGER_UNIT_HALF_STROKE;
  const casingBox: StockObstacleBox = {
    xMin: 156 - metrics.casingHalf,
    xMax: 804 + metrics.casingHalf,
    yMin: 104 - metrics.casingHalf,
    yMax: 494 + metrics.casingHalf,
  };
  const laptopBase: StockObstacleBox[] =
    input.deviceShape === "laptop"
      ? [
          {
            xMin: 124 - half,
            xMax: 836 + half,
            yMin: 494 - half,
            yMax: 504 + half,
          },
        ]
      : [];
  return [
    casingBox,
    ...laptopBase,
    ...(input.deviceShape === "notebook" ? _getNotebookRingBoxes() : []),
    ..._getStorageAndImpressionBoxes(pose, metrics.casingHalf),
  ];
}

/** Collects obstacles inside the device casing around `surfaceLabel`. */
export function getLedgerSurfaceLabelObstacles(
  input: Readonly<Input>,
  pose: Readonly<LedgerFramePose>,
  metrics: Readonly<LedgerThemeMetrics>,
): StockObstacleBox[] {
  const half = LEDGER_UNIT_HALF_STROKE;
  return [
    { xMin: 194 - half, xMax: 766 + half, yMin: 162 - half, yMax: 414 + half },
    ..._getConnectionBoxes(pose, metrics.casingHalf),
    ...(input.deviceShape === "notebook" ? _getNotebookRingBoxes() : []),
    ..._getStorageAndImpressionBoxes(pose, metrics.casingHalf),
  ];
}

/** Collects visible row rules and writing marks inside the ledger page. */
export function getLedgerPageEntryObstacles(
  pose: Readonly<LedgerFramePose>,
  metrics: Readonly<LedgerThemeMetrics>,
): StockObstacleBox[] {
  const half = LEDGER_UNIT_HALF_STROKE;
  return pose.entryVisible.flatMap((visible, index) => {
    if (!visible) {
      return [];
    }
    const rowY = 196 + index * 54;
    return [
      { xMin: 208, xMax: 752, yMin: rowY + 25 - half, yMax: rowY + 25 + half },
      {
        xMin: 208,
        xMax: 220,
        yMin: rowY - 8 - metrics.emphasisHalf,
        yMax: rowY - 8 + metrics.emphasisHalf,
      },
    ];
  });
}
