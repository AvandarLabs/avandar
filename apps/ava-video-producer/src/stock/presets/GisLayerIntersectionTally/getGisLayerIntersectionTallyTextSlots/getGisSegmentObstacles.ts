import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { GisPoint } from "../GisLayerIntersectionTallyTextGeometry";

/** Stroked line segment in SVG viewBox coordinates with half-stroke width. */
export type GisStrokedSegment = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  halfStroke: number;
};

/** Opaque circular obstacle in SVG viewBox coordinates. */
export type GisCircleObstacle = {
  cx: number;
  cy: number;
  radius: number;
};

/** Combined obstacle geometry collected for one GIS frame pose. */
export type GisPoseObstacles = {
  boxes: StockObstacleBox[];
  segments: GisStrokedSegment[];
  circles: GisCircleObstacle[];
};

const SVG_MITER_LIMIT = 4;

function _getClosedMiterBoxes(
  vertices: readonly GisPoint[],
  halfStroke: number,
): StockObstacleBox[] {
  const count = vertices.length;
  return vertices.flatMap((current, index) => {
    const previous = vertices[(index - 1 + count) % count];
    const next = vertices[(index + 1) % count];
    const inDx = previous.x - current.x;
    const inDy = previous.y - current.y;
    const outDx = next.x - current.x;
    const outDy = next.y - current.y;
    const inLength = Math.hypot(inDx, inDy);
    const outLength = Math.hypot(outDx, outDy);
    if (inLength === 0 || outLength === 0) {
      return [];
    }
    const unitInX = inDx / inLength;
    const unitInY = inDy / inLength;
    const unitOutX = outDx / outLength;
    const unitOutY = outDy / outLength;
    const sinHalfAngle = Math.hypot(unitInX - unitOutX, unitInY - unitOutY) / 2;
    const bisectorX = unitInX + unitOutX;
    const bisectorY = unitInY + unitOutY;
    const bisectorLength = Math.hypot(bisectorX, bisectorY);
    if (
      sinHalfAngle <= 0 ||
      bisectorLength === 0 ||
      1 / sinHalfAngle > SVG_MITER_LIMIT
    ) {
      return [];
    }
    const miterLength = halfStroke / sinHalfAngle;
    const tipX = current.x - (bisectorX / bisectorLength) * miterLength;
    const tipY = current.y - (bisectorY / bisectorLength) * miterLength;
    return [
      {
        xMin: Math.min(current.x, tipX),
        xMax: Math.max(current.x, tipX),
        yMin: Math.min(current.y, tipY),
        yMax: Math.max(current.y, tipY),
      },
    ];
  });
}

/** Converts a closed stroked polygon into edge segments and miter tips. */
export function getGisClosedPolygonObstacles(
  vertices: readonly GisPoint[],
  halfStroke: number,
): Pick<GisPoseObstacles, "boxes" | "segments"> {
  const count = vertices.length;
  const segments: GisStrokedSegment[] = vertices.map((start, index) => {
    const end = vertices[(index + 1) % count];
    return {
      x1: start.x,
      y1: start.y,
      x2: end.x,
      y2: end.y,
      halfStroke,
    };
  });
  return { boxes: _getClosedMiterBoxes(vertices, halfStroke), segments };
}

function _clipSlopedSegmentToBand(
  segment: Readonly<GisStrokedSegment>,
  band: Readonly<StockSlotLineBox>,
  normalX: number,
  normalY: number,
): StockObstacleBox | undefined {
  const { x1, y1, x2, y2 } = segment;
  const dy = y2 - y1;
  const tA = (band.yMin - normalY - y1) / dy;
  const tB = (band.yMax + normalY - y1) / dy;
  const tStart = Math.max(0, Math.min(tA, tB));
  const tEnd = Math.min(1, Math.max(tA, tB));
  if (tEnd < tStart) {
    return undefined;
  }
  const dx = x2 - x1;
  const xA = x1 + dx * tStart;
  const xB = x1 + dx * tEnd;
  return {
    xMin: Math.min(xA, xB) - normalX,
    xMax: Math.max(xA, xB) + normalX,
    yMin: Math.max(Math.min(y1, y2) - normalY, band.yMin),
    yMax: Math.min(Math.max(y1, y2) + normalY, band.yMax),
  };
}

function _clipSegmentToBand(
  segment: Readonly<GisStrokedSegment>,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox | undefined {
  const { x1, y1, x2, y2, halfStroke } = segment;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return {
      xMin: x1 - halfStroke,
      xMax: x1 + halfStroke,
      yMin: y1 - halfStroke,
      yMax: y1 + halfStroke,
    };
  }
  const normalX = Math.abs(dy / length) * halfStroke;
  const normalY = Math.abs(dx / length) * halfStroke;
  const yLow = Math.min(y1, y2) - normalY;
  const yHigh = Math.max(y1, y2) + normalY;
  if (yHigh <= band.yMin || yLow >= band.yMax) {
    return undefined;
  }
  if (Math.abs(dy) < 1e-9) {
    return {
      xMin: Math.min(x1, x2) - normalX,
      xMax: Math.max(x1, x2) + normalX,
      yMin: yLow,
      yMax: yHigh,
    };
  }
  return _clipSlopedSegmentToBand(segment, band, normalX, normalY);
}

function _clipCircleToBand(
  circle: Readonly<GisCircleObstacle>,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox | undefined {
  const { cx, cy, radius } = circle;
  if (cy + radius <= band.yMin || cy - radius >= band.yMax) {
    return undefined;
  }
  const nearestY = Math.max(band.yMin, Math.min(cy, band.yMax));
  const dy = Math.abs(cy - nearestY);
  const dx = dy < radius ? Math.sqrt(radius * radius - dy * dy) : 0;
  return {
    xMin: cx - dx,
    xMax: cx + dx,
    yMin: Math.max(cy - radius, band.yMin),
    yMax: Math.min(cy + radius, band.yMax),
  };
}

/** Shifts all pose obstacle boxes, segments, and circles by `(-dx, -dy)`. */
export function shiftGisPoseObstacles(
  obstacles: Readonly<GisPoseObstacles>,
  deltaX: number,
  deltaY: number,
): GisPoseObstacles {
  return {
    boxes: obstacles.boxes.map((box) => {
      return {
        xMin: box.xMin - deltaX,
        xMax: box.xMax - deltaX,
        yMin: box.yMin - deltaY,
        yMax: box.yMax - deltaY,
      };
    }),
    segments: obstacles.segments.map((segment) => {
      return {
        ...segment,
        x1: segment.x1 - deltaX,
        y1: segment.y1 - deltaY,
        x2: segment.x2 - deltaX,
        y2: segment.y2 - deltaY,
      };
    }),
    circles: obstacles.circles.map((circle) => {
      return {
        ...circle,
        cx: circle.cx - deltaX,
        cy: circle.cy - deltaY,
      };
    }),
  };
}

/** Clips stroked segments and circles tightly against slot line bands. */
export function getClippedGisObstacles(
  obstacles: Readonly<GisPoseObstacles>,
  bands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  const segmentBoxes = obstacles.segments.flatMap((segment) => {
    return bands.flatMap((band) => {
      const box = _clipSegmentToBand(segment, band);
      return box ? [box] : [];
    });
  });
  const circleBoxes = obstacles.circles.flatMap((circle) => {
    return bands.flatMap((band) => {
      const box = _clipCircleToBand(circle, band);
      return box ? [box] : [];
    });
  });
  return [...obstacles.boxes, ...segmentBoxes, ...circleBoxes];
}
