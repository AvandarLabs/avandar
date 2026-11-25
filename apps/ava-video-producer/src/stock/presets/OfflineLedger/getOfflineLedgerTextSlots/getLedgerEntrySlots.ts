import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  LEDGER_UNIT_HALF_STROKE,
  OFFLINE_LEDGER_ITEM,
  createLedgerNeighbor,
  getLedgerSlotDiagnostic,
  type LedgerFramePose,
  type LedgerThemeMetrics,
} from "../OfflineLedgerTextGeometry";
import {
  getLedgerPageEntryObstacles,
  getLedgerSurfaceLabelObstacles,
} from "./getLedgerObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../OfflineLedger.schema";

/** Shared theme, timeline, and scaled geometry metrics for ledger slots. */
export type LedgerBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly LedgerFramePose[];
  metrics: Readonly<LedgerThemeMetrics>;
};

function _getCasingInnerRect(
  baseSlot: WrappedTextSlot,
  metrics: Readonly<LedgerThemeMetrics>,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 648,
    height: 390,
    radius: metrics.casingRadius,
    stroke: metrics.casingHalf,
    top: 104,
  });
  return {
    x: 156 + metrics.casingHalf + inset,
    y: 104 + metrics.casingHalf,
    width: Math.max(0.01, 648 - (metrics.casingHalf + inset) * 2),
    height: Math.max(0.01, 390 - metrics.casingHalf * 2),
  };
}

function _getPageInnerRect(
  baseSlot: WrappedTextSlot,
  metrics: Readonly<LedgerThemeMetrics>,
): StockTextRectangle {
  const half = LEDGER_UNIT_HALF_STROKE;
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 572,
    height: 252,
    radius: metrics.pageRadius,
    stroke: half,
    top: 162,
  });
  return {
    x: 194 + half + inset,
    y: 162 + half,
    width: Math.max(0.01, 572 - (half + inset) * 2),
    height: Math.max(0.01, 252 - half * 2),
  };
}

function _buildEntryPair(
  theme: ResolvedVideoTheme,
  entry: Readonly<Input["entries"][number]>,
  index: number,
  rowY: number,
): WrappedTextSlot[] {
  return [
    getStockLabelSlot(
      theme,
      OFFLINE_LEDGER_ITEM,
      ["entries", index, "label"],
      entry.label,
      232,
      rowY,
      220,
      14,
      2,
    ),
    getStockLabelSlot(
      theme,
      OFFLINE_LEDGER_ITEM,
      ["entries", index, "value"],
      entry.value,
      472,
      rowY,
      280,
      14,
      2,
    ),
  ];
}

/** Declares the casing-enclosed `surfaceLabel` slot. */
export function getLedgerSurfaceSlot(
  context: Readonly<LedgerBuildContext>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      OFFLINE_LEDGER_ITEM,
      ["surfaceLabel"],
      input.surfaceLabel,
      480,
      146,
      600,
      14,
      2,
    ),
    anchor: "middle",
  };
  const casingRect = _getCasingInnerRect(baseSlot, metrics);
  const obstacles = timeline.flatMap((pose) => {
    return getLedgerSurfaceLabelObstacles(input, pose, metrics);
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: casingRect.x,
        top: casingRect.y,
        right: casingRect.x + casingRect.width,
        bottom: casingRect.y + casingRect.height,
      },
      obstacles,
    }),
    ...getLedgerSlotDiagnostic({
      theme,
      boxNeighbor: createLedgerNeighbor("device.casing", "sketch.box"),
      shapeNeighbor: createLedgerNeighbor("ledger.connection", "sketch.shape"),
      motionNeighbor: createLedgerNeighbor(
        "ledger.motion",
        "motion.exit.easing",
      ),
    }),
  };
}

/** Declares page-enclosed label and value slots for every ledger entry. */
export function getLedgerEntrySlots(
  context: Readonly<LedgerBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const diagnostic = getLedgerSlotDiagnostic({
    theme,
    boxNeighbor: createLedgerNeighbor("ledger.page", "sketch.box"),
    shapeNeighbor: createLedgerNeighbor("ledger.entryRule", "sketch.shape"),
    motionNeighbor: createLedgerNeighbor(
      "ledger.motion",
      "motion.reveal.easing",
    ),
  });
  return input.entries.flatMap((entry, index) => {
    const obstacles = timeline
      .filter((pose) => {
        return pose.entryVisible[index];
      })
      .flatMap((pose) => {
        return getLedgerPageEntryObstacles(pose, metrics);
      });
    return _buildEntryPair(theme, entry, index, 196 + index * 54).map(
      (baseSlot) => {
        const innerRect = getIntersectedStockBounds(
          _getPageInnerRect(baseSlot, metrics),
          _getCasingInnerRect(baseSlot, metrics),
        );
        return {
          ...baseSlot,
          availableBounds: getBoundsClearedOfObstacles({
            bands: getStockSlotLineBounds(baseSlot),
            initial: {
              left: innerRect.x,
              top: innerRect.y,
              right: innerRect.x + innerRect.width,
              bottom: innerRect.y + innerRect.height,
            },
            obstacles,
          }),
          ...diagnostic,
        };
      },
    );
  });
}
