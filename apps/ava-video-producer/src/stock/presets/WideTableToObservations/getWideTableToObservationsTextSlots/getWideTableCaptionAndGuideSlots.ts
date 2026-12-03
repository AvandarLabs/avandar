import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  WIDE_UNIT_HALF_STROKE,
  createWideTableNeighbor,
  getWideTableSlotDiagnostic,
  type WideTableFramePose,
} from "../WideTableToObservationsTextGeometry";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { WideTableStaticSpec } from "./getWideTableStaticSpecs";
import type {
  WideStripGuideEntry,
  WideTableBuildContext,
  WideTableStaticEntry,
} from "./getWideTableStripEntries";

type StaticSlotOptions = {
  context: WideTableBuildContext;
  staticEntries: readonly WideTableStaticEntry[];
  guideEntries: readonly WideStripGuideEntry[];
};

type CrossPhaseBoxes = {
  heading: readonly StockObstacleBox[];
  sourceForHeading: readonly StockObstacleBox[];
  sourceForResult: readonly StockObstacleBox[];
  result: readonly StockObstacleBox[];
};

function _getStripCardObstacles(
  timeline: readonly WideTableFramePose[],
  isVisible: (pose: Readonly<WideTableFramePose>) => boolean,
): StockObstacleBox[] {
  return timeline.filter(isVisible).flatMap((pose) => {
    return pose.strips
      .filter((strip) => {
        return strip.visible;
      })
      .map((strip) => {
        return {
          xMin: strip.x - WIDE_UNIT_HALF_STROKE,
          xMax: strip.x + strip.width + WIDE_UNIT_HALF_STROKE,
          yMin: strip.y - 22 - WIDE_UNIT_HALF_STROKE,
          yMax: strip.y + 54 + WIDE_UNIT_HALF_STROKE,
        };
      });
  });
}

function _getLiveGuideObstacles(
  timeline: readonly WideTableFramePose[],
  isVisible: (pose: Readonly<WideTableFramePose>) => boolean,
  guideEntries: readonly WideStripGuideEntry[],
): StockObstacleBox[] {
  if (guideEntries.length === 0) {
    return [];
  }
  return timeline.filter(isVisible).flatMap((pose) => {
    return guideEntries.flatMap(({ sourceIndex, entry }) => {
      const strip = pose.strips[sourceIndex];
      if (!entry.isVisible(strip)) {
        return [];
      }
      const live = entry.getLiveOrigin(strip);
      const deltaX = live.x - entry.slot.x;
      const deltaY = live.y - entry.slot.y;
      return entry.lineBounds.map((box) => {
        return {
          xMin: box.xMin + deltaX,
          xMax: box.xMax + deltaX,
          yMin: box.yMin + deltaY,
          yMax: box.yMax + deltaY,
        };
      });
    });
  });
}

function _getGroupLineBoxes(
  entries: readonly WideTableStaticEntry[],
  group: WideTableStaticSpec["group"],
): StockObstacleBox[] {
  return entries
    .filter(({ spec }) => {
      return spec.group === group;
    })
    .flatMap(({ lineBounds }) => {
      return lineBounds;
    });
}

function _getCrossPhaseBoxes(
  timeline: readonly WideTableFramePose[],
  entries: readonly WideTableStaticEntry[],
): CrossPhaseBoxes {
  const hasHeadingOverlap = timeline.some((pose) => {
    return pose.sourceGuidesVisible && pose.ledgerHeadingsVisible;
  });
  const hasResultOverlap = timeline.some((pose) => {
    return pose.sourceGuidesVisible && pose.rootVisible && pose.frame >= 111;
  });
  const sourceBoxes =
    hasHeadingOverlap || hasResultOverlap
      ? _getGroupLineBoxes(entries, "source")
      : [];
  const resultBoxes = hasResultOverlap
    ? entries
        .filter(({ spec }) => {
          return spec.slotId === "copy.result";
        })
        .flatMap(({ lineBounds }) => {
          return lineBounds;
        })
    : [];
  return {
    heading: hasHeadingOverlap ? _getGroupLineBoxes(entries, "heading") : [],
    sourceForHeading: hasHeadingOverlap ? sourceBoxes : [],
    sourceForResult: hasResultOverlap ? sourceBoxes : [],
    result: resultBoxes,
  };
}

function _getEntryCrossPhaseBoxes(
  spec: Readonly<WideTableStaticSpec>,
  cross: Readonly<CrossPhaseBoxes>,
): readonly StockObstacleBox[] {
  if (spec.group === "heading") {
    return cross.sourceForHeading;
  }
  if (spec.slotId === "copy.result") {
    return cross.sourceForResult;
  }
  if (spec.group === "source") {
    return [...cross.heading, ...cross.result];
  }
  return [];
}

function _finalizeStaticEntry(
  context: Readonly<WideTableBuildContext>,
  entry: Readonly<WideTableStaticEntry>,
  guideEntries: readonly WideStripGuideEntry[],
  crossPhaseBoxes: readonly StockObstacleBox[],
): WrappedTextSlot {
  const { spec, slot, lineBounds } = entry;
  const obstacles = [
    ..._getStripCardObstacles(context.timeline, spec.isVisible),
    ..._getLiveGuideObstacles(context.timeline, spec.isVisible, guideEntries),
    ...crossPhaseBoxes,
  ];
  return {
    ...slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: lineBounds,
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getWideTableSlotDiagnostic({
      theme: context.theme,
      boxNeighbor: createWideTableNeighbor("strip.card", "sketch.box"),
      motionNeighbor: createWideTableNeighbor(
        "table.reveal",
        "motion.reveal.easing",
      ),
      motionKinds: ["travel", "reveal"],
    }),
  };
}

/** Declares caption, column-heading, ledger, and source-guide slots. */
export function getWideTableCaptionAndGuideSlots({
  context,
  staticEntries,
  guideEntries,
}: Readonly<StaticSlotOptions>): WrappedTextSlot[] {
  const cross = _getCrossPhaseBoxes(context.timeline, staticEntries);
  return staticEntries.map((entry) => {
    return _finalizeStaticEntry(
      context,
      entry,
      guideEntries,
      _getEntryCrossPhaseBoxes(entry.spec, cross),
    );
  });
}
