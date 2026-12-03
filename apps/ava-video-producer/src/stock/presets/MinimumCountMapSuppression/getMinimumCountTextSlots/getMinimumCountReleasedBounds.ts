import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  MINIMUM_COUNT_CELL_SIZE,
  MINIMUM_COUNT_STROKE_HALF,
  type MinimumCountFramePose,
  type MinimumCountObstacle,
  type MinimumCountPoint,
} from "../MinimumCountMapSuppressionTextGeometry";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { makePublicCellsFromInput } from "../makePublicCellsFromInput";

function _createZeroCircleBounds(
  base: Readonly<SingleLineTextSlot>,
  origin: MinimumCountPoint,
): StockTextRectangle {
  const centerX = origin.x + 85;
  const centerY = origin.y + 76;
  const innerRadius = 10 - MINIMUM_COUNT_STROKE_HALF;
  const paint = getStockTextPaint(base);
  const maxDy = paint
    ? Math.max(Math.abs(centerY - paint.yMin), Math.abs(paint.yMax - centerY))
    : 0;
  const innerHalfX =
    maxDy < innerRadius
      ? Math.floor(Math.sqrt(innerRadius ** 2 - maxDy ** 2) * 64) / 64
      : 0;
  return {
    x: centerX - innerHalfX,
    y: centerY - innerRadius,
    width: Math.max(0.01, innerHalfX * 2),
    height: innerRadius * 2,
  };
}

/** Computes settled tile and optional zero-circle bounds for one token. */
export function createMinimumCountSettledBounds(
  base: Readonly<SingleLineTextSlot>,
  origin: MinimumCountPoint,
  status: ReturnType<typeof makePublicCellsFromInput>[number]["status"],
  cornerRadius: number,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: base,
    width: MINIMUM_COUNT_CELL_SIZE.width,
    height: MINIMUM_COUNT_CELL_SIZE.height,
    radius: cornerRadius,
    stroke: MINIMUM_COUNT_STROKE_HALF,
    top: origin.y,
  });
  const tileInner: StockTextRectangle = {
    x: origin.x + MINIMUM_COUNT_STROKE_HALF + inset,
    y: origin.y + MINIMUM_COUNT_STROKE_HALF,
    width: Math.max(
      0.01,
      MINIMUM_COUNT_CELL_SIZE.width - (MINIMUM_COUNT_STROKE_HALF + inset) * 2,
    ),
    height: MINIMUM_COUNT_CELL_SIZE.height - MINIMUM_COUNT_STROKE_HALF * 2,
  };
  const boundedTile = getIntersectedStockBounds(
    base.availableBounds ?? STOCK_TEXT_CANVAS,
    tileInner,
  );
  return status === "zero"
    ? getIntersectedStockBounds(
        boundedTile,
        _createZeroCircleBounds(base, origin),
      )
    : boundedTile;
}

/** Collects non-owning static text obstacle boxes for one released token. */
export function createMinimumCountStaticTextObstacles(
  allSlots: readonly TextSlot[],
  cellIndex: number,
): MinimumCountObstacle[] {
  const ownIds = new Set([
    `cells.${cellIndex}.local.count`,
    `cells.${cellIndex}.public.count`,
  ]);
  return allSlots.flatMap((slot) => {
    if (ownIds.has(slot.slotId) || slot.slotId.endsWith(".public.count")) {
      return [];
    }
    const paint = getStockTextPaint(slot);
    return paint ? [{ shape: "box", box: paint, kind: "plain" }] : [];
  });
}

/** Collects peer traveling count obstacle boxes active at `framePose`. */
export function createMinimumCountPeerObstaclesAtFrame(
  framePose: Readonly<MinimumCountFramePose>,
  cellIndex: number,
  peerPaints: ReadonlyMap<number, Readonly<StockTextRectangle>>,
): MinimumCountObstacle[] {
  return framePose.releasedTokens.flatMap((peer) => {
    if (peer.index === cellIndex || peer.opacity <= 0) {
      return [];
    }
    const localPaint = peerPaints.get(peer.index);
    if (!localPaint) {
      return [];
    }
    return [
      {
        shape: "box",
        box: {
          xMin: peer.x + localPaint.x,
          xMax: peer.x + localPaint.x + localPaint.width,
          yMin: peer.y + localPaint.y,
          yMax: peer.y + localPaint.y + localPaint.height,
        },
        kind: "plain",
        motion: "travel",
      },
    ];
  });
}

/** Maps each released cell index to its anchor-relative painted rectangle. */
export function createMinimumCountPeerPaintMap(
  releasedSlots: readonly SingleLineTextSlot[],
): Map<number, StockTextRectangle> {
  return new Map(
    releasedSlots.flatMap((slot) => {
      const match = slot.slotId.match(/^cells\.(\d+)\.public\.count$/);
      const paint = getStockTextPaint(slot);
      return match && paint
        ? [
            [
              Number(match[1]),
              {
                x: paint.xMin - slot.x,
                y: paint.yMin - slot.y,
                width: paint.xMax - paint.xMin,
                height: paint.yMax - paint.yMin,
              },
            ],
          ]
        : [];
    }),
  );
}
