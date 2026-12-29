import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { getLocalCopyBoundsWithinCanvas } from "../getLocalCopyBoundsWithinCanvas";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import { prop } from "@avandar/utils";

type Point = { x: number; y: number };
type Pose = Point & { angle: number };
type Edges = { left: number; right: number; top: number; bottom: number };

/** Sheet dimensions and painted poses used by SourcePassageCopy. */
export type SourceCopySheet = {
  width: number;
  height: number;
  radius: number;
  poses: readonly Pose[];
};

type CornerOptions = {
  edges: Edges;
  point: Point;
  center: Point;
  core: Point;
  radius: number;
  sine: number;
  cosine: number;
};

function _clipToSheet({
  bounds,
  corners,
  sheet,
  angle,
}: Readonly<{
  bounds: Edges;
  corners: readonly Point[];
  sheet: SourceCopySheet;
  angle: number;
}>): Edges {
  // Inside the stroke, the rounded rect is an inset box plus a radius.
  const stroke = 0.5;
  const center = { x: sheet.width / 2, y: sheet.height / 2 };
  const radius = Math.max(
    0,
    Math.min(sheet.radius, center.x, center.y) - stroke,
  );
  const core = { x: center.x - stroke - radius, y: center.y - stroke - radius };
  const radians = (angle * Math.PI) / 180;
  const rotation = { sine: Math.sin(radians), cosine: Math.cos(radians) };
  return corners.reduce((limits, point) => {
    return _clipAtCorner({
      edges: limits,
      point,
      center,
      core,
      radius,
      ...rotation,
    });
  }, bounds);
}

function _clipAtCorner({
  edges,
  point,
  center,
  core,
  radius,
  sine,
  cosine,
}: Readonly<CornerOptions>): Edges {
  const x = point.x - center.x;
  const y = point.y - center.y;
  const localX = x * cosine + y * sine;
  const localY = y * cosine - x * sine;
  const dx = localX - Math.max(-core.x, Math.min(core.x, localX));
  const dy = localY - Math.max(-core.y, Math.min(core.y, localY));
  const distance = Math.hypot(dx, dy);
  if (distance <= radius) {
    return edges;
  }
  // Project the tangent at the violated edge onto the fitter's dominant axis.
  const normalX = (cosine * dx - sine * dy) / distance;
  const normalY = (sine * dx + cosine * dy) / distance;
  const overflow = distance - radius;
  if (Math.abs(normalX) > Math.abs(normalY)) {
    const limit = point.x - overflow / normalX;
    return normalX < 0
      ? { ...edges, left: Math.max(edges.left, limit) }
      : { ...edges, right: Math.min(edges.right, limit) };
  }
  const limit = point.y - overflow / normalY;
  return normalY < 0
    ? { ...edges, top: Math.max(edges.top, limit) }
    : { ...edges, bottom: Math.min(edges.bottom, limit) };
}

/**
 * Checks each upright ink box against the rounded sheet painted by
 * ProvenanceSource. The returned rectangle stays in the label's local
 * coordinates so the text fitter can report the limiting edge.
 */
export function getSourceCopyBounds(
  sheet: Readonly<SourceCopySheet>,
  slot: WrappedTextSlot,
): StockTextRectangle {
  const canvas = sheet.poses.reduce<StockTextRectangle>((bounds, pose) => {
    return getLocalCopyBoundsWithinCanvas(bounds, pose);
  }, STOCK_TEXT_CANVAS);
  const corners = getStockSlotLineBounds(slot).flatMap((line) => {
    return [
      { x: line.xMin, y: line.yMin },
      { x: line.xMin, y: line.yMax },
      { x: line.xMax, y: line.yMin },
      { x: line.xMax, y: line.yMax },
    ];
  });
  if (!corners.length) {
    return canvas;
  }
  const edges = {
    left: canvas.x,
    right: canvas.x + canvas.width,
    top: canvas.y,
    bottom: canvas.y + canvas.height,
  };
  const angles = new Set(
    sheet.poses.map(prop("angle")),
  );
  const clipped = Array.from(angles).reduce((bounds, angle) => {
    return _clipToSheet({ bounds, corners, sheet, angle });
  }, edges);
  return {
    x: clipped.left,
    y: clipped.top,
    width: clipped.right - clipped.left,
    height: clipped.bottom - clipped.top,
  };
}
