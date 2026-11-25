import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  CONFLICT_BRACE_BAR_Y,
  CONFLICT_BRACE_LEFT_X,
  CONFLICT_BRACE_RIGHT_X,
  CONFLICT_BRACE_TIP_Y,
  CONFLICT_CENTER_X,
  CONFLICT_RULE_HALF_SPAN,
  CONFLICT_RULE_Y,
  createConflictBounds,
  doConflictIntervalsOverlap,
  getConflictVerticalBands,
  type ConflictFrameSnapshot,
  type ConflictLineBand,
  type ConflictThemeMetrics,
} from "../QualifyApparentConflictTextGeometry";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../QualifyApparentConflict.schema";

type ConflictStatementObstacleContext = {
  index: 0 | 1;
  isContext: boolean;
  placement: Input["contextPlacement"];
  timeline: readonly ConflictFrameSnapshot[];
  metrics: Readonly<ConflictThemeMetrics>;
  markPaint: ConflictLineBand | undefined;
  openingBands: readonly ConflictLineBand[];
  connectorBands: readonly ConflictLineBand[];
  partnerClaimBands: readonly ConflictLineBand[];
  partnerContextBands: readonly ConflictLineBand[];
};

function _clampForStaticRule(
  bands: readonly ConflictLineBand[],
  isContext: boolean,
  placement: Input["contextPlacement"],
  defaultHalf: number,
): StockTextRectangle {
  const hitsRule = bands.some((band) => {
    return doConflictIntervalsOverlap(
      band.xMin,
      band.xMax,
      -CONFLICT_RULE_HALF_SPAN,
      CONFLICT_RULE_HALF_SPAN,
    );
  });
  if (!hitsRule) {
    return { x: -960, y: 0, width: 1920, height: STOCK_TEXT_CANVAS.height };
  }
  const belowRule = isContext && placement === "below";
  return createConflictBounds({
    left: -960,
    top: belowRule ? CONFLICT_RULE_Y + defaultHalf : 0,
    right: 960,
    bottom: belowRule
      ? STOCK_TEXT_CANVAS.height
      : CONFLICT_RULE_Y - defaultHalf,
  });
}

function _getPartnerEdge(
  band: ConflictLineBand,
  partnerBands: readonly ConflictLineBand[],
  partnerTranslateX: number,
  index: 0 | 1,
): number | undefined {
  const matches = partnerBands.filter((partnerBand) => {
    return doConflictIntervalsOverlap(
      band.yMin,
      band.yMax,
      partnerBand.yMin,
      partnerBand.yMax,
    );
  });
  if (matches.length === 0) {
    return undefined;
  }
  return index === 0
    ? Math.min(
        ...matches.map((partnerBand) => {
          return partnerTranslateX + partnerBand.xMin;
        }),
      )
    : Math.max(
        ...matches.map((partnerBand) => {
          return partnerTranslateX + partnerBand.xMax;
        }),
      );
}

function _getFramePartnerEdge(
  band: ConflictLineBand,
  frame: ConflictFrameSnapshot,
  context: Readonly<ConflictStatementObstacleContext>,
): number | undefined {
  const partnerPose = frame.statements[context.index === 0 ? 1 : 0];
  const activePartner = [
    ...(partnerPose.claimVisible ? context.partnerClaimBands : []),
    ...(partnerPose.contextVisible ? context.partnerContextBands : []),
  ];
  return activePartner.length > 0
    ? _getPartnerEdge(
        band,
        activePartner,
        partnerPose.translateX,
        context.index,
      )
    : undefined;
}

function _getHorizontalObstacleHits(
  band: ConflictLineBand,
  frame: ConflictFrameSnapshot,
  context: Readonly<ConflictStatementObstacleContext>,
): { dividerHits: boolean; markHits: boolean } {
  const dividerHits =
    frame.dividerVisible &&
    doConflictIntervalsOverlap(
      band.yMin,
      band.yMax,
      frame.dividerTop,
      frame.dividerBottom,
    );
  const markHits =
    frame.markVisible &&
    context.markPaint !== undefined &&
    doConflictIntervalsOverlap(
      band.yMin,
      band.yMax,
      context.markPaint.yMin,
      context.markPaint.yMax,
    );
  return { dividerHits, markHits };
}

function _clampFrameHorizontal(
  edges: { left: number; right: number },
  band: ConflictLineBand,
  frame: ConflictFrameSnapshot,
  context: Readonly<ConflictStatementObstacleContext>,
): { left: number; right: number } {
  const pose = frame.statements[context.index];
  const { defaultHalf } = context.metrics;
  const { dividerHits, markHits } = _getHorizontalObstacleHits(
    band,
    frame,
    context,
  );
  const partnerEdge = _getFramePartnerEdge(band, frame, context);
  const width = STOCK_TEXT_CANVAS.width;
  if (context.index === 0) {
    const rightCap = Math.min(
      width,
      dividerHits ? CONFLICT_CENTER_X - defaultHalf : width,
      markHits && context.markPaint ? context.markPaint.xMin : width,
      partnerEdge ?? width,
    );
    return {
      left: Math.max(edges.left, -pose.translateX),
      right: Math.min(edges.right, rightCap - pose.translateX),
    };
  }
  const leftCap = Math.max(
    0,
    dividerHits ? CONFLICT_CENTER_X + defaultHalf : 0,
    markHits && context.markPaint ? context.markPaint.xMax : 0,
    partnerEdge ?? 0,
  );
  return {
    left: Math.max(edges.left, leftCap - pose.translateX),
    right: Math.min(edges.right, width - pose.translateX),
  };
}

function _getBraceTopForSpan(
  globalMinX: number,
  globalMaxX: number,
  defaultHalf: number,
): number {
  const hitsTip =
    doConflictIntervalsOverlap(
      globalMinX,
      globalMaxX,
      CONFLICT_BRACE_LEFT_X - defaultHalf,
      CONFLICT_BRACE_LEFT_X + defaultHalf,
    ) ||
    doConflictIntervalsOverlap(
      globalMinX,
      globalMaxX,
      CONFLICT_BRACE_RIGHT_X - defaultHalf,
      CONFLICT_BRACE_RIGHT_X + defaultHalf,
    );
  if (hitsTip) {
    return Math.min(CONFLICT_BRACE_TIP_Y, CONFLICT_BRACE_BAR_Y - defaultHalf);
  }
  const hitsBar = doConflictIntervalsOverlap(
    globalMinX,
    globalMaxX,
    CONFLICT_BRACE_LEFT_X - defaultHalf,
    CONFLICT_BRACE_RIGHT_X + defaultHalf,
  );
  return hitsBar
    ? CONFLICT_BRACE_BAR_Y - defaultHalf
    : STOCK_TEXT_CANVAS.height;
}

function _clampFrameVertical(
  edges: { top: number; bottom: number },
  band: ConflictLineBand,
  frame: ConflictFrameSnapshot,
  context: Readonly<ConflictStatementObstacleContext>,
): { top: number; bottom: number } {
  const pose = frame.statements[context.index];
  const globalMinX = pose.translateX + band.xMin;
  const globalMaxX = pose.translateX + band.xMax;
  const openingMaxY = frame.openingVisible
    ? context.openingBands.reduce((maxY, openingBand) => {
        return doConflictIntervalsOverlap(
          globalMinX,
          globalMaxX,
          openingBand.xMin,
          openingBand.xMax,
        )
          ? Math.max(maxY, openingBand.yMax)
          : maxY;
      }, edges.top)
    : edges.top;
  const braceTop = frame.resolutionVisible
    ? _getBraceTopForSpan(globalMinX, globalMaxX, context.metrics.defaultHalf)
    : STOCK_TEXT_CANVAS.height;
  const connectorMinY = frame.resolutionVisible
    ? context.connectorBands.reduce((minY, connectorBand) => {
        return doConflictIntervalsOverlap(
          globalMinX,
          globalMaxX,
          connectorBand.xMin,
          connectorBand.xMax,
        )
          ? Math.min(minY, connectorBand.yMin)
          : minY;
      }, edges.bottom)
    : edges.bottom;
  return {
    top: Math.max(edges.top, openingMaxY),
    bottom: Math.min(edges.bottom, braceTop, connectorMinY),
  };
}

/**
 * Intersects rule, canvas, divider, mark, brace, and partner clearances across
 * every visible frame of one statement slot.
 */
export function getConflictStatementFrameBounds(
  slot: WrappedTextSlot,
  context: Readonly<ConflictStatementObstacleContext>,
): StockTextRectangle {
  const bands = getConflictVerticalBands(slot);
  const staticBounds = _clampForStaticRule(
    bands,
    context.isContext,
    context.placement,
    context.metrics.defaultHalf,
  );
  const initialEdges = {
    left: staticBounds.x,
    top: staticBounds.y,
    right: staticBounds.x + staticBounds.width,
    bottom: staticBounds.y + staticBounds.height,
  };
  const finalEdges = context.timeline.reduce((edges, frame) => {
    const pose = frame.statements[context.index];
    const visible = context.isContext ? pose.contextVisible : pose.claimVisible;
    if (!visible) {
      return edges;
    }
    return bands.reduce((current, band) => {
      const horizontal = _clampFrameHorizontal(current, band, frame, context);
      const vertical = _clampFrameVertical(current, band, frame, context);
      return {
        left: horizontal.left,
        top: vertical.top,
        right: horizontal.right,
        bottom: vertical.bottom,
      };
    }, edges);
  }, initialEdges);
  return getIntersectedStockBounds(
    staticBounds,
    createConflictBounds(finalEdges),
  );
}
