import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

type SegmentOptions = {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  halfStroke: number;
  roundCap?: boolean;
};

type JigTwoSegmentArmOptions = {
  startX: number;
  startY: number;
  cornerX: number;
  cornerY: number;
  endX: number;
  endY: number;
  halfStroke: number;
};

/** Returns the stroked box of one segment with butt or round caps. */
export function getJigStrokedSegmentBox(
  options: Readonly<SegmentOptions>,
): StockObstacleBox {
  const { startX, startY, endX, endY, halfStroke, roundCap = false } = options;
  if (roundCap) {
    return {
      xMin: Math.min(startX, endX) - halfStroke,
      xMax: Math.max(startX, endX) + halfStroke,
      yMin: Math.min(startY, endY) - halfStroke,
      yMax: Math.max(startY, endY) + halfStroke,
    };
  }
  const deltaX = endX - startX;
  const deltaY = endY - startY;
  const length = Math.hypot(deltaX, deltaY);
  const offsetX =
    length > 0 ? Math.abs((-deltaY / length) * halfStroke) : halfStroke;
  const offsetY =
    length > 0 ? Math.abs((deltaX / length) * halfStroke) : halfStroke;
  return {
    xMin: Math.min(startX, endX) - offsetX,
    xMax: Math.max(startX, endX) + offsetX,
    yMin: Math.min(startY, endY) - offsetY,
    yMax: Math.max(startY, endY) + offsetY,
  };
}

function _getCornerMiterBox(
  options: Readonly<JigTwoSegmentArmOptions>,
): StockObstacleBox {
  const { startX, startY, cornerX, cornerY, endX, endY, halfStroke } = options;
  const firstLength = Math.hypot(cornerX - startX, cornerY - startY);
  const secondLength = Math.hypot(endX - cornerX, endY - cornerY);
  if (firstLength === 0 || secondLength === 0) {
    return {
      xMin: cornerX - halfStroke,
      xMax: cornerX + halfStroke,
      yMin: cornerY - halfStroke,
      yMax: cornerY + halfStroke,
    };
  }
  const ux1 = (startX - cornerX) / firstLength;
  const uy1 = (startY - cornerY) / firstLength;
  const ux2 = (endX - cornerX) / secondLength;
  const uy2 = (endY - cornerY) / secondLength;
  const dot = Math.max(-1, Math.min(1, ux1 * ux2 + uy1 * uy2));
  const halfSine = Math.sqrt(Math.max(1e-6, (1 - dot) / 2));
  const miterLength = halfStroke * Math.min(4, 1 / halfSine);
  return {
    xMin: cornerX - miterLength,
    xMax: cornerX + miterLength,
    yMin: cornerY - miterLength,
    yMax: cornerY + miterLength,
  };
}

/** Returns stroked segment and miter-join boxes for a two-segment arm. */
export function getJigTwoSegmentArmBoxes(
  options: Readonly<JigTwoSegmentArmOptions>,
): StockObstacleBox[] {
  const { startX, startY, cornerX, cornerY, endX, endY, halfStroke } = options;
  return [
    getJigStrokedSegmentBox({
      startX,
      startY,
      endX: cornerX,
      endY: cornerY,
      halfStroke,
    }),
    getJigStrokedSegmentBox({
      startX: cornerX,
      startY: cornerY,
      endX,
      endY,
      halfStroke,
    }),
    _getCornerMiterBox(options),
  ];
}
