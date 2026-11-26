import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockTextPaint } from "../../../primitives/stockTextSlots";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { ColdChainSlotBuildContext } from "./getColdChainLegendSlots";
import type { ColdChainObstacle } from "./getColdChainObstaclesForPose";

/** Matches moving container identity-ribbon slot identifiers. */
export const COLD_CHAIN_RIBBON_SLOT_PATTERN = /^crates\.(\d+)\.id$/;

/** Local-space paint bands for one crate's moving identity ribbon. */
export type ColdChainRibbonBandEntry = Readonly<{
  crateIndex: number;
  laneY: number;
  bands: readonly StockObstacleBox[];
}>;

/** Precomputed pose, static-text, and moving-ribbon obstacle sets. */
export type PreparedColdChainObstacles = Readonly<{
  staticPoseObstacles: ColdChainSlotBuildContext["poseObstacles"];
  staticTextObstacles: readonly ColdChainObstacle[];
  ribbonBands: readonly ColdChainRibbonBandEntry[];
}>;

/** Returns exact per-line or single-line paint bands for a text slot. */
export function getColdChainSlotBands(slot: TextSlot): StockObstacleBox[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

/** Translates moving identity-ribbon bands into world space for one pose. */
export function translateColdChainRibbonBands(
  ribbonBands: readonly ColdChainRibbonBandEntry[],
  containerXs: readonly number[],
  excludeCrateIndex?: number,
): ColdChainObstacle[] {
  return ribbonBands.flatMap(({ crateIndex, laneY, bands }) => {
    if (crateIndex === excludeCrateIndex) {
      return [];
    }
    const deltaX = containerXs[crateIndex];
    return bands.map((band): ColdChainObstacle => {
      return {
        kind: "motion",
        xMin: band.xMin + deltaX,
        xMax: band.xMax + deltaX,
        yMin: band.yMin + laneY,
        yMax: band.yMax + laneY,
      };
    });
  });
}

/**
 * Prepares per-pose static-slot obstacles (including translated moving
 * `crates.*.id` paint bands) and static text obstacles for moving ribbons.
 */
export function prepareColdChainClearanceObstacles(
  slots: readonly TextSlot[],
  context: ColdChainSlotBuildContext,
): PreparedColdChainObstacles {
  const ribbonBands = slots.flatMap((slot): ColdChainRibbonBandEntry[] => {
    const match = slot.slotId.match(COLD_CHAIN_RIBBON_SLOT_PATTERN);
    if (!match || slot.text.trim().length === 0) {
      return [];
    }
    const crateIndex = Number(match[1]);
    return [
      {
        crateIndex,
        laneY: 165 + crateIndex * 50,
        bands: getColdChainSlotBands(slot),
      },
    ];
  });
  const staticTextObstacles = slots.flatMap((slot): ColdChainObstacle[] => {
    if (
      COLD_CHAIN_RIBBON_SLOT_PATTERN.test(slot.slotId) ||
      slot.text.trim().length === 0
    ) {
      return [];
    }
    return getColdChainSlotBands(slot).map((band): ColdChainObstacle => {
      return { kind: "solid", ...band };
    });
  });
  const staticPoseObstacles = context.poseObstacles.map(
    ({ pose, obstacles }) => {
      return {
        pose,
        obstacles: [
          ...obstacles,
          ...translateColdChainRibbonBands(ribbonBands, pose.containerXs),
        ],
      };
    },
  );
  return { staticPoseObstacles, staticTextObstacles, ribbonBands };
}
