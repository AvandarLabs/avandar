import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  COLD_CHAIN_CUSTODY_ITEM,
  createColdChainNeighbor,
  getColdChainSlotDiagnostic,
  getColdChainTimelineFromTheme,
} from "../ColdChainCustodyTextGeometry";
import { getColdChainClearanceRelations } from "./getColdChainClearanceRelations";
import {
  getColdChainLegendSlots,
  type ColdChainSlotBuildContext,
} from "./getColdChainLegendSlots";
import { getColdChainObstaclesForPose } from "./getColdChainObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ColdChainCustody.schema";

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

function _clearStaticSlot(
  slot: WrappedTextSlot,
  poseObstacles: ColdChainSlotBuildContext["poseObstacles"],
): StockTextRectangle {
  const bands = getStockSlotLineBounds(slot);
  return poseObstacles.reduce<StockTextRectangle>((current, { obstacles }) => {
    return getIntersectedStockBounds(
      current,
      getBoundsClearedOfObstacles({
        bands,
        initial: CANVAS_EDGES,
        obstacles,
      }),
    );
  }, STOCK_TEXT_CANVAS);
}

function _clearMovingSlot(
  slot: WrappedTextSlot,
  crateIndex: number,
  laneY: number,
  poseObstacles: ColdChainSlotBuildContext["poseObstacles"],
): StockTextRectangle {
  const bands = getStockSlotLineBounds(slot);
  const initialCanvas: StockTextRectangle = {
    x: -STOCK_TEXT_CANVAS.width,
    y: -STOCK_TEXT_CANVAS.height,
    width: STOCK_TEXT_CANVAS.width * 3,
    height: STOCK_TEXT_CANVAS.height * 3,
  };
  return poseObstacles.reduce<StockTextRectangle>(
    (current, { pose, obstacles }) => {
      const deltaX = pose.containerXs[crateIndex];
      const shiftedCanvas: StockBoundsEdges = {
        left: STOCK_TEXT_CANVAS.x - deltaX,
        top: STOCK_TEXT_CANVAS.y - laneY,
        right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width - deltaX,
        bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height - laneY,
      };
      const shiftedObstacles: StockObstacleBox[] = obstacles.map((obstacle) => {
        return {
          xMin: obstacle.xMin - deltaX,
          xMax: obstacle.xMax - deltaX,
          yMin: obstacle.yMin - laneY,
          yMax: obstacle.yMax - laneY,
        };
      });
      return getIntersectedStockBounds(
        current,
        getBoundsClearedOfObstacles({
          bands,
          initial: shiftedCanvas,
          obstacles: shiftedObstacles,
        }),
      );
    },
    initialCanvas,
  );
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

function _getHeaderAndStopSlots(
  context: ColdChainSlotBuildContext,
): WrappedTextSlot[] {
  const { input, theme, poseObstacles } = context;
  const globeDiagnostic = getColdChainSlotDiagnostic({
    theme,
    shapeNeighbor:
      input.geographyMode === "globe-and-schematic"
        ? createColdChainNeighbor("scene.globe", "sketch.shape")
        : undefined,
  });
  const headers: WrappedTextSlot[] = [
    getStockLabelSlot(
      theme,
      COLD_CHAIN_CUSTODY_ITEM,
      ["sceneLabel"],
      input.sceneLabel,
      32,
      30,
      700,
      12,
      3,
    ),
    getStockLabelSlot(
      theme,
      COLD_CHAIN_CUSTODY_ITEM,
      ["copy", "schematic"],
      input.copy.schematic,
      32,
      55,
      650,
      12,
      3,
    ),
  ].map((baseSlot) => {
    return {
      ...baseSlot,
      availableBounds: _clearStaticSlot(baseSlot, poseObstacles),
      ...globeDiagnostic,
    };
  });
  const stops = input.stops.map((stop, index): WrappedTextSlot => {
    const baseSlot = getStockLabelSlot(
      theme,
      COLD_CHAIN_CUSTODY_ITEM,
      ["stops", index, "label"],
      stop.label,
      200 + index * 230,
      100,
      220,
      12,
      3,
    );
    return {
      ...baseSlot,
      availableBounds: _clearStaticSlot(baseSlot, poseObstacles),
    };
  });
  return [...headers, ...stops];
}

function _getCrateSlots(context: ColdChainSlotBuildContext): WrappedTextSlot[] {
  const { input, theme, poseObstacles } = context;
  return input.crates.flatMap((crate, index): WrappedTextSlot[] => {
    const laneY = 165 + index * 50;
    const laneDiagnostic = getColdChainSlotDiagnostic({
      theme,
      boxNeighbor: createColdChainNeighbor(
        `crates.${index}.ackMark`,
        "sketch.box",
      ),
      shapeNeighbor: createColdChainNeighbor(
        `crates.${index}.track`,
        "sketch.shape",
      ),
      motionNeighbor: createColdChainNeighbor(
        `crates.${index}.travel`,
        "motion.travel.easing",
      ),
    });
    const labelBase = getStockLabelSlot(
      theme,
      COLD_CHAIN_CUSTODY_ITEM,
      ["crates", index, "label"],
      crate.label,
      32,
      laneY - 5,
      190,
      12,
      3,
    );
    const ribbonSlots: WrappedTextSlot[] = input.showIdentityRibbon
      ? [
          (() => {
            const ribbonBase = getStockLabelSlot(
              theme,
              COLD_CHAIN_CUSTODY_ITEM,
              ["crates", index, "id"],
              crate.id,
              22,
              -5,
              185,
              12,
              2,
            );
            return {
              ...ribbonBase,
              availableBounds: _clearMovingSlot(
                ribbonBase,
                index,
                laneY,
                poseObstacles,
              ),
              ...laneDiagnostic,
            };
          })(),
        ]
      : [];
    return [
      {
        ...labelBase,
        availableBounds: _clearStaticSlot(labelBase, poseObstacles),
        ...laneDiagnostic,
      },
      ...ribbonSlots,
    ];
  });
}

/**
 * Declares every mounted heading, stop, crate, moving identity ribbon, legend,
 * and total text slot for `cold-chain-custody`.
 */
export function getColdChainCustodyTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getColdChainTimelineFromTheme(input, theme);
  const poseObstacles = timeline.map((pose) => {
    return {
      pose,
      obstacles: getColdChainObstaclesForPose({ input, theme, pose }),
    };
  });
  const context: ColdChainSlotBuildContext = { input, theme, poseObstacles };
  const slots = [
    ..._getHeaderAndStopSlots(context),
    ..._getCrateSlots(context),
    ...getColdChainLegendSlots(context),
  ];
  return withStockTextClearance(
    slots,
    getColdChainClearanceRelations(input),
  ).map(_clampClearedSlot);
}
