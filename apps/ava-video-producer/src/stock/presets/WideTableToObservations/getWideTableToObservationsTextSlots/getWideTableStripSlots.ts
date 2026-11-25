import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  WIDE_UNIT_HALF_STROKE,
  createWideTableNeighbor,
  getWideTableSlotDiagnostic,
  type WideStripPose,
  type WideTableFramePose,
} from "../WideTableToObservationsTextGeometry";
import {
  getWideTableStripEntries,
  type WideStripLabelEntry,
  type WideTableBuildContext,
} from "./getWideTableStripEntries";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

function _getStripCardOuterBox(
  strip: Readonly<WideStripPose>,
): StockObstacleBox {
  return {
    xMin: strip.x - WIDE_UNIT_HALF_STROKE,
    xMax: strip.x + strip.width + WIDE_UNIT_HALF_STROKE,
    yMin: strip.y - 22 - WIDE_UNIT_HALF_STROKE,
    yMax: strip.y + 54 + WIDE_UNIT_HALF_STROKE,
  };
}

function _getEntryContainerBounds(
  entry: Readonly<WideStripLabelEntry>,
  visiblePoses: ReadonlyArray<Readonly<WideStripPose>>,
): StockTextRectangle {
  return visiblePoses.reduce<StockTextRectangle>((current, strip) => {
    const live = entry.getLiveOrigin(strip);
    const deltaX = live.x - entry.slot.x;
    const deltaY = live.y - entry.slot.y;
    const withCanvas = getIntersectedStockBounds(current, {
      x: -deltaX,
      y: -deltaY,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
    if (!entry.isInsideCard) {
      return withCanvas;
    }
    return getIntersectedStockBounds(withCanvas, {
      x: strip.x + WIDE_UNIT_HALF_STROKE - deltaX,
      y: strip.y - 22 + WIDE_UNIT_HALF_STROKE - deltaY,
      width: Math.max(0.01, strip.width - WIDE_UNIT_HALF_STROKE * 2),
      height: Math.max(0.01, 76 - WIDE_UNIT_HALF_STROKE * 2),
    });
  }, STOCK_TEXT_CANVAS);
}

function _getSiblingLineBoxes(
  entry: Readonly<WideStripLabelEntry>,
  siblings: readonly WideStripLabelEntry[],
  strip: Readonly<WideStripPose>,
): StockObstacleBox[] {
  return siblings.flatMap((sibling) => {
    if (sibling.kind === entry.kind || !sibling.isVisible(strip)) {
      return [];
    }
    const siblingLive = sibling.getLiveOrigin(strip);
    const deltaX = siblingLive.x - sibling.slot.x;
    const deltaY = siblingLive.y - sibling.slot.y;
    return sibling.lineBounds.map((box) => {
      return {
        xMin: box.xMin + deltaX,
        xMax: box.xMax + deltaX,
        yMin: box.yMin + deltaY,
        yMax: box.yMax + deltaY,
      };
    });
  });
}

function _getEntryObstaclesForFrame(
  entry: Readonly<WideStripLabelEntry>,
  siblings: readonly WideStripLabelEntry[],
  pose: Readonly<WideTableFramePose>,
  sourceIndex: number,
): StockObstacleBox[] {
  const strip = pose.strips[sourceIndex];
  if (!entry.isVisible(strip)) {
    return [];
  }
  const live = entry.getLiveOrigin(strip);
  const deltaX = live.x - entry.slot.x;
  const deltaY = live.y - entry.slot.y;
  const cardBoxes = pose.strips
    .filter((candidate) => {
      return (
        candidate.visible &&
        (!entry.isInsideCard || candidate.sourceIndex !== sourceIndex)
      );
    })
    .map(_getStripCardOuterBox);
  const siblingBoxes = _getSiblingLineBoxes(entry, siblings, strip);
  return [...cardBoxes, ...siblingBoxes].map((box) => {
    return {
      xMin: box.xMin - deltaX,
      xMax: box.xMax - deltaX,
      yMin: box.yMin - deltaY,
      yMax: box.yMax - deltaY,
    };
  });
}

function _finalizeStripEntry(
  context: Readonly<WideTableBuildContext>,
  entry: Readonly<WideStripLabelEntry>,
  siblings: readonly WideStripLabelEntry[],
  sourceIndex: number,
): WrappedTextSlot {
  const { theme, timeline } = context;
  const visibleStrips = timeline
    .map((pose) => {
      return pose.strips[sourceIndex];
    })
    .filter((strip) => {
      return entry.isVisible(strip);
    });
  const container = _getEntryContainerBounds(entry, visibleStrips);
  const obstacles = timeline.flatMap((pose) => {
    return _getEntryObstaclesForFrame(entry, siblings, pose, sourceIndex);
  });
  return {
    ...entry.slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: entry.lineBounds,
      initial: {
        left: container.x,
        top: container.y,
        right: container.x + container.width,
        bottom: container.y + container.height,
      },
      obstacles,
    }),
    ...getWideTableSlotDiagnostic({
      theme,
      boxNeighbor: createWideTableNeighbor("strip.card", "sketch.box"),
      motionNeighbor: createWideTableNeighbor(
        "strip.travel",
        "motion.travel.easing",
      ),
      motionKinds: ["travel", "reveal"],
    }),
  };
}

/** Declares all moving measurement strip slots. */
export function getWideTableStripSlots(
  context: Readonly<WideTableBuildContext>,
): WrappedTextSlot[] {
  return context.input.measures.flatMap((_measure, measureIndex) => {
    return context.input.subjects.flatMap((_subject, subjectIndex) => {
      const sourceIndex = measureIndex * 2 + subjectIndex;
      const entries = getWideTableStripEntries(
        context,
        subjectIndex,
        measureIndex,
      );
      return entries.map((entry) => {
        return _finalizeStripEntry(context, entry, entries, sourceIndex);
      });
    });
  });
}
