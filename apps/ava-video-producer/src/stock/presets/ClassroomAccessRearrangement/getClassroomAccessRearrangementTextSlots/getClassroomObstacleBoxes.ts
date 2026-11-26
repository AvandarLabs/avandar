import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../ClassroomAccessRearrangement.schema";
import type {
  ClassroomFramePose,
  ClassroomPoint,
  ClassroomThemeMetrics,
} from "../ClassroomAccessRearrangementTextGeometry";

type HalfPlanePredicate = (point: Readonly<ClassroomPoint>) => boolean;

type HalfPlaneIntersection = (
  first: Readonly<ClassroomPoint>,
  second: Readonly<ClassroomPoint>,
) => ClassroomPoint;

const WALKING_SCALE = 36 / 48;

function _clipPolygonHalfPlane(
  polygon: readonly ClassroomPoint[],
  isInside: HalfPlanePredicate,
  intersect: HalfPlaneIntersection,
): ClassroomPoint[] {
  if (polygon.length === 0) {
    return [];
  }
  return polygon.flatMap((current, index) => {
    const previous = polygon[(index + polygon.length - 1) % polygon.length];
    const currentIn = isInside(current);
    const previousIn = isInside(previous);
    if (currentIn && previousIn) {
      return [current];
    }
    if (currentIn) {
      return [intersect(previous, current), current];
    }
    return previousIn ? [intersect(previous, current)] : [];
  });
}

function _intersectVertical(
  first: Readonly<ClassroomPoint>,
  second: Readonly<ClassroomPoint>,
  boundX: number,
): ClassroomPoint {
  const ratio = (boundX - first.x) / (second.x - first.x);
  return { x: boundX, y: first.y + ratio * (second.y - first.y) };
}

function _intersectHorizontal(
  first: Readonly<ClassroomPoint>,
  second: Readonly<ClassroomPoint>,
  boundY: number,
): ClassroomPoint {
  const ratio = (boundY - first.y) / (second.y - first.y);
  return { x: first.x + ratio * (second.x - first.x), y: boundY };
}

function _getTablePolygon(
  angleDeg: number,
  halfStroke: number,
): ClassroomPoint[] {
  const radians = (angleDeg * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const halfW = 95 + halfStroke;
  const halfH = 35 + halfStroke;
  return [
    { x: -halfW, y: -halfH },
    { x: halfW, y: -halfH },
    { x: halfW, y: halfH },
    { x: -halfW, y: halfH },
  ].map(({ x, y }) => {
    return {
      x: 380 + x * cosine - y * sine,
      y: 370 + x * sine + y * cosine,
    };
  });
}

function _clipTableVertical(
  tablePoly: readonly ClassroomPoint[],
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const clipped = _clipPolygonHalfPlane(
    _clipPolygonHalfPlane(
      tablePoly,
      (point) => {
        return point.x >= band.xMin;
      },
      (first, second) => {
        return _intersectVertical(first, second, band.xMin);
      },
    ),
    (point) => {
      return point.x <= band.xMax;
    },
    (first, second) => {
      return _intersectVertical(first, second, band.xMax);
    },
  );
  if (clipped.length === 0) {
    return [];
  }
  const ys = clipped.map((point) => {
    return point.y;
  });
  return [
    {
      xMin: band.xMin,
      xMax: band.xMax,
      yMin: Math.min(...ys),
      yMax: Math.max(...ys),
    },
  ];
}

function _clipTableHorizontal(
  tablePoly: readonly ClassroomPoint[],
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  const clipped = _clipPolygonHalfPlane(
    _clipPolygonHalfPlane(
      tablePoly,
      (point) => {
        return point.y >= band.yMin;
      },
      (first, second) => {
        return _intersectHorizontal(first, second, band.yMin);
      },
    ),
    (point) => {
      return point.y <= band.yMax;
    },
    (first, second) => {
      return _intersectHorizontal(first, second, band.yMax);
    },
  );
  if (clipped.length === 0) {
    return [];
  }
  const xs = clipped.map((point) => {
    return point.x;
  });
  return [
    {
      xMin: Math.min(...xs),
      xMax: Math.max(...xs),
      yMin: band.yMin,
      yMax: band.yMax,
    },
  ];
}

function _getTableSlicesForBand(
  tablePoly: readonly ClassroomPoint[],
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox[] {
  return [
    ..._clipTableVertical(tablePoly, band),
    ..._clipTableHorizontal(tablePoly, band),
  ];
}

function _getLearnerBodyBox(
  learner: Readonly<Input["learners"][number]>,
  position: Readonly<ClassroomPoint>,
  metrics: Readonly<ClassroomThemeMetrics>,
): StockObstacleBox {
  if (learner.movementIcon === "walking") {
    const half = metrics.personHalfStroke;
    return {
      xMin: position.x - (10 + half) * WALKING_SCALE,
      xMax: position.x + (10 + half) * WALKING_SCALE,
      yMin: position.y - (21 + half) * WALKING_SCALE,
      yMax: position.y + (25 + half) * WALKING_SCALE,
    };
  }
  const half = metrics.defaultHalfStroke;
  return {
    xMin: position.x - 14 - half,
    xMax: position.x + 17 + half,
    yMin: position.y - 21 - half,
    yMax: position.y + 24 + half,
  };
}

function _getApproachTraceBoxes(
  pose: Readonly<ClassroomFramePose>,
  halfStroke: number,
): StockObstacleBox[] {
  if (!pose.approachTraceVisible) {
    return [];
  }
  return [
    {
      xMin: 160 - halfStroke,
      xMax: 160 + halfStroke,
      yMin: 250,
      yMax: 490 + halfStroke,
    },
    {
      xMin: 160 - halfStroke,
      xMax: 605,
      yMin: 490 - halfStroke,
      yMax: 490 + halfStroke,
    },
  ];
}

/**
 * Collects board, desk, approach-trace, learner-body, and exact rotated-table
 * slice obstacles in global coordinates at `pose` for `bands`.
 */
export function getClassroomObstacleBoxes(
  input: Readonly<Input>,
  pose: Readonly<ClassroomFramePose>,
  metrics: Readonly<ClassroomThemeMetrics>,
  bands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  const boardBox: StockObstacleBox = {
    xMin: 340 - pose.boardHalfStroke,
    xMax: 690 + pose.boardHalfStroke,
    yMin: 100 - pose.boardHalfStroke,
    yMax: 205 + pose.boardHalfStroke,
  };
  const deskBoxes = pose.desks.map((desk) => {
    return {
      xMin: desk.x - metrics.defaultHalfStroke,
      xMax: desk.x + 88 + metrics.defaultHalfStroke,
      yMin: desk.y - metrics.defaultHalfStroke,
      yMax: desk.y + 42 + metrics.defaultHalfStroke,
    };
  });
  const bodyBoxes = input.learners.map((learner, index) => {
    return _getLearnerBodyBox(learner, pose.learners[index], metrics);
  });
  const tablePoly = _getTablePolygon(
    pose.tableAngleDeg,
    metrics.defaultHalfStroke,
  );
  const tableBoxes = bands.flatMap((band) => {
    return _getTableSlicesForBand(tablePoly, band);
  });
  return [
    boardBox,
    ...deskBoxes,
    ..._getApproachTraceBoxes(pose, metrics.defaultHalfStroke),
    ...bodyBoxes,
    ...tableBoxes,
  ];
}
