import { prop } from "@avandar/utils";
import { CONVOY_UNIT_HALF_STROKE } from "../ConvoyRouteDetourTextGeometry";
import { getConvoyRouteFromRole } from "../getConvoyRouteFromRole";
import { getConvoyVehicleBoxes } from "./getConvoyVehicleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../ConvoyRouteDetour.schema";
import type {
  ConvoyFramePose,
  ConvoyThemeMetrics,
} from "../ConvoyRouteDetourTextGeometry";

type Point = Readonly<{ x: number; y: number }>;

type ThickSegment = Readonly<{
  from: Point;
  to: Point;
  halfStroke: number;
}>;

function _toCanvasPoint(point: Point): Point {
  return { x: 80 + point.x * 800, y: 180 + point.y * 280 };
}

function _getAxisClipInterval(
  start: number,
  end: number,
  minValue: number,
  maxValue: number,
): readonly [number, number] | undefined {
  const delta = end - start;
  if (Math.abs(delta) < 1e-12) {
    return start >= minValue && start <= maxValue ? [0, 1] : undefined;
  }
  const first = (minValue - start) / delta;
  const second = (maxValue - start) / delta;
  const low = Math.max(0, Math.min(first, second));
  const high = Math.min(1, Math.max(first, second));
  return low <= high ? [low, high] : undefined;
}

function _getSegmentPads(segment: ThickSegment): {
  padX: number;
  padY: number;
} {
  const deltaX = segment.to.x - segment.from.x;
  const deltaY = segment.to.y - segment.from.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length === 0) {
    return { padX: 0, padY: 0 };
  }
  return {
    padX: (segment.halfStroke * Math.abs(deltaY)) / length,
    padY: (segment.halfStroke * Math.abs(deltaX)) / length,
  };
}

function _buildSubSegmentBox(
  segment: ThickSegment,
  interval: readonly [number, number],
): StockObstacleBox {
  const { padX, padY } = _getSegmentPads(segment);
  const deltaX = segment.to.x - segment.from.x;
  const deltaY = segment.to.y - segment.from.y;
  const x0 = segment.from.x + deltaX * interval[0];
  const y0 = segment.from.y + deltaY * interval[0];
  const x1 = segment.from.x + deltaX * interval[1];
  const y1 = segment.from.y + deltaY * interval[1];
  return {
    xMin: Math.min(x0, x1) - padX,
    xMax: Math.max(x0, x1) + padX,
    yMin: Math.min(y0, y1) - padY,
    yMax: Math.max(y0, y1) + padY,
  };
}

function _clipSegmentsToBands(
  segments: readonly ThickSegment[],
  bands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  return segments.flatMap((segment) => {
    const { padX, padY } = _getSegmentPads(segment);
    return bands.flatMap((band) => {
      const xClip = _getAxisClipInterval(
        segment.from.x,
        segment.to.x,
        band.xMin - padX,
        band.xMax + padX,
      );
      const yClip = _getAxisClipInterval(
        segment.from.y,
        segment.to.y,
        band.yMin - padY,
        band.yMax + padY,
      );
      return [
        ...(xClip ? [_buildSubSegmentBox(segment, xClip)] : []),
        ...(yClip ? [_buildSubSegmentBox(segment, yClip)] : []),
      ];
    });
  });
}

function _getRouteSegmentsAndJoins(
  input: Readonly<Input>,
  timeline: readonly ConvoyFramePose[],
  metrics: Readonly<ConvoyThemeMetrics>,
): { segments: ThickSegment[]; joins: StockObstacleBox[] } {
  const maxDetourHalf = Math.max(
    metrics.emphasisHalf,
    ...timeline.map(prop("detourHalf")),
  );
  const segments: ThickSegment[] = [];
  const joins: StockObstacleBox[] = [];
  input.routes.forEach((route, index) => {
    if (
      !timeline.some((pose) => {
        return pose.routeVisible[index];
      })
    ) {
      return;
    }
    const halfStroke =
      route.role === "detour" ? maxDetourHalf : metrics.heavyHalf;
    const points = route.points.map(_toCanvasPoint);
    points.slice(1).forEach((to, segIndex) => {
      segments.push({ from: points[segIndex], to, halfStroke });
    });
    points.slice(1, -1).forEach((vertex) => {
      joins.push({
        xMin: vertex.x - halfStroke,
        xMax: vertex.x + halfStroke,
        yMin: vertex.y - halfStroke,
        yMax: vertex.y + halfStroke,
      });
    });
  });
  return { segments, joins };
}

function _getDepotAndGateBoxes(
  depot: Point,
  dest: Point,
  metrics: Readonly<ConvoyThemeMetrics>,
): StockObstacleBox[] {
  const keeperScale = 30 / 48;
  const roofMiter = CONVOY_UNIT_HALF_STROKE / 0.8;
  return [
    {
      xMin: depot.x - 20 - CONVOY_UNIT_HALF_STROKE,
      xMax: depot.x + 20 + CONVOY_UNIT_HALF_STROKE,
      yMin: depot.y - 57 - roofMiter,
      yMax: depot.y - 22 + CONVOY_UNIT_HALF_STROKE,
    },
    {
      xMin: dest.x - 25 - metrics.emphasisHalf,
      xMax: dest.x + 25 + metrics.emphasisHalf,
      yMin: dest.y - 52,
      yMax: dest.y - 28,
    },
    {
      xMin: dest.x + 42 + (-10 - metrics.personStrokeHalf) * keeperScale,
      xMax: dest.x + 42 + (10 + metrics.personStrokeHalf) * keeperScale,
      yMin: dest.y - 40 + (-21 - metrics.personStrokeHalf) * keeperScale,
      yMax: dest.y - 40 + (25 + metrics.personStrokeHalf) * keeperScale,
    },
  ];
}

function _getObstructionAndGateSegments(
  input: Readonly<Input>,
  dest: Point,
  obsCenter: Point,
  timeline: readonly ConvoyFramePose[],
  metrics: Readonly<ConvoyThemeMetrics>,
): { boxes: StockObstacleBox[]; segments: ThickSegment[] } {
  const boxes =
    input.obstruction.kind === "bridge-closure"
      ? [-28, 28].map((offsetX) => {
          return {
            xMin: obsCenter.x + offsetX - metrics.emphasisHalf,
            xMax: obsCenter.x + offsetX + metrics.emphasisHalf,
            yMin: obsCenter.y - 24,
            yMax: obsCenter.y + 24,
          };
        })
      : [];
  const gateSegments: ThickSegment[] = timeline.map((pose) => {
    return {
      from: { x: dest.x - 25, y: dest.y - 40 },
      to: {
        x: dest.x + 25 - 42 * pose.gateReveal,
        y: dest.y - 40 - 28 * pose.gateReveal,
      },
      halfStroke: metrics.emphasisHalf,
    };
  });
  const obsSegments: ThickSegment[] = [
    {
      from: { x: obsCenter.x - 20, y: obsCenter.y - 17 },
      to: { x: obsCenter.x + 20, y: obsCenter.y + 17 },
      halfStroke: metrics.obstructionXHalf,
    },
    {
      from: { x: obsCenter.x - 20, y: obsCenter.y + 17 },
      to: { x: obsCenter.x + 20, y: obsCenter.y - 17 },
      halfStroke: metrics.obstructionXHalf,
    },
  ];
  return { boxes, segments: [...obsSegments, ...gateSegments] };
}

/** Collects road, obstruction, depot, gate, keeper, and vehicle obstacles. */
export function getConvoyObstacleBoxes(
  input: Readonly<Input>,
  timeline: readonly ConvoyFramePose[],
  metrics: Readonly<ConvoyThemeMetrics>,
  bands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  const blocked = getConvoyRouteFromRole({ input, role: "blocked" }).points;
  const depot = _toCanvasPoint(blocked[0]);
  const dest = _toCanvasPoint(blocked[blocked.length - 1]);
  const start = blocked[input.obstruction.segmentIndex];
  const end = blocked[input.obstruction.segmentIndex + 1];
  const obsCenter = {
    x: 80 + (start.x + end.x) * 400,
    y: 180 + (start.y + end.y) * 140,
  };
  const routes = _getRouteSegmentsAndJoins(input, timeline, metrics);
  const obsAndGate = _getObstructionAndGateSegments(
    input,
    dest,
    obsCenter,
    timeline,
    metrics,
  );
  return [
    ...routes.joins,
    ..._getDepotAndGateBoxes(depot, dest, metrics),
    ...obsAndGate.boxes,
    ...getConvoyVehicleBoxes(
      input.vehicle,
      timeline,
      metrics.defaultHalf,
      bands,
    ),
    ..._clipSegmentsToBands(
      [...routes.segments, ...obsAndGate.segments],
      bands,
    ),
  ];
}
