import {
  MOBILE_CLINIC_STROKE_HALF,
  getMobileClinicSitePoint,
  type MobileClinicFramePose,
  type MobileClinicMotionKind,
  type MobileClinicObstacle,
  type MobileClinicPoint,
  type MobileClinicThemeMetrics,
} from "../MobileClinicRelocationTextGeometry";
import { getMobileClinicPolylinePolygons } from "./getMobileClinicPolylinePolygons";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../MobileClinicRelocation.schema";

function _createPolygonObstacles(
  polygons: ReadonlyArray<readonly MobileClinicPoint[]>,
  kind: "box" | "shape" | "plain",
  motions?: readonly MobileClinicMotionKind[],
): MobileClinicObstacle[] {
  return polygons.map((points) => {
    return { shape: "polygon", points, kind, motions };
  });
}

function _createVehicleWheelsAndAwning(
  pose: Readonly<MobileClinicFramePose>,
): MobileClinicObstacle[] {
  const wheelRadius = 7 + MOBILE_CLINIC_STROKE_HALF;
  const awningPoints: MobileClinicPoint[] = [
    { x: pose.x - 42, y: pose.y - 22 },
    { x: pose.x + 20, y: pose.y - 22 },
    { x: pose.x + 20 + pose.awning * 10, y: pose.y - 22 - pose.awning * 22 },
    { x: pose.x - 42 - pose.awning * 10, y: pose.y - 22 - pose.awning * 22 },
  ];
  return [
    {
      shape: "circle",
      cx: pose.x - 26,
      cy: pose.y + 20,
      radius: wheelRadius,
      kind: "shape",
      motions: ["travel"],
    },
    {
      shape: "circle",
      cx: pose.x + 28,
      cy: pose.y + 20,
      radius: wheelRadius,
      kind: "shape",
      motions: ["travel"],
    },
    {
      shape: "polygon",
      points: awningPoints,
      kind: "plain",
      motions: ["travel", "exit", "entrance"],
    },
  ];
}

function _createVehiclePoseObstacles(
  pose: Readonly<MobileClinicFramePose>,
  vehicleStrokeHalf: number,
): MobileClinicObstacle[] {
  const bodyPoints: MobileClinicPoint[] = [
    { x: pose.x - 42, y: pose.y - 21 },
    { x: pose.x + 23, y: pose.y - 21 },
    { x: pose.x + 42, y: pose.y - 3 },
    { x: pose.x + 42, y: pose.y + 18 },
    { x: pose.x - 42, y: pose.y + 18 },
  ];
  const bodyStrokes = getMobileClinicPolylinePolygons({
    points: bodyPoints,
    halfStroke: vehicleStrokeHalf,
    closed: true,
  });
  return [
    {
      shape: "polygon",
      points: bodyPoints,
      kind: "shape",
      motions: ["travel"],
    },
    ..._createPolygonObstacles(bodyStrokes, "shape", ["travel"]),
    ..._createVehicleWheelsAndAwning(pose),
  ];
}

function _createOneBookingSegments(
  personIndex: number,
  slotIndex: number,
): MobileClinicObstacle[] {
  const half = MOBILE_CLINIC_STROKE_HALF;
  const startX = 62 + personIndex * 114 + 12;
  const laneX = 617 + slotIndex * 2;
  const laneY =
    personIndex < 5 ? 384 + personIndex * 3 : 398 + (personIndex - 5) * 2;
  const slotY = 160 + slotIndex * 44;
  const boxes: StockObstacleBox[] = [
    {
      xMin: startX - half,
      xMax: startX + half,
      yMin: laneY - half,
      yMax: 418 + half,
    },
    {
      xMin: Math.min(startX, laneX) - half,
      xMax: Math.max(startX, laneX) + half,
      yMin: laneY - half,
      yMax: laneY + half,
    },
    {
      xMin: laneX - half,
      xMax: laneX + half,
      yMin: Math.min(laneY, slotY) - half,
      yMax: Math.max(laneY, slotY) + half,
    },
    {
      xMin: laneX - half,
      xMax: 642 + half,
      yMin: slotY - half,
      yMax: slotY + half,
    },
  ];
  return boxes.map((box) => {
    return { shape: "box", box, kind: "shape" };
  });
}

function _createRouteAndSiteMarkers(
  sitePoints: readonly MobileClinicPoint[],
  routeStrokeHalf: number,
): MobileClinicObstacle[] {
  const half = MOBILE_CLINIC_STROKE_HALF;
  const routeQuads = getMobileClinicPolylinePolygons({
    points: [sitePoints[0], sitePoints[1]],
    halfStroke: routeStrokeHalf,
  });
  const routeCaps: MobileClinicObstacle[] = sitePoints.map((point) => {
    return {
      shape: "circle",
      cx: point.x,
      cy: point.y,
      radius: routeStrokeHalf,
      kind: "shape",
    };
  });
  const siteMarkers: MobileClinicObstacle[] = sitePoints.map((point) => {
    return {
      shape: "circle",
      cx: point.x,
      cy: point.y,
      radius: 9 + half,
      kind: "shape",
    };
  });
  return [
    ..._createPolygonObstacles(routeQuads, "shape"),
    ...routeCaps,
    ...siteMarkers,
  ];
}

function _createMapStaticObstacles(
  input: Readonly<Input>,
  metrics: Readonly<MobileClinicThemeMetrics>,
): MobileClinicObstacle[] {
  const sitePoints = input.sites.map(getMobileClinicSitePoint);
  const half = MOBILE_CLINIC_STROKE_HALF;
  const globe: MobileClinicObstacle[] =
    input.view === "globe-to-local"
      ? [
          {
            shape: "circle",
            cx: 565,
            cy: 136,
            radius: 35 + half,
            kind: "shape",
          },
        ]
      : [];
  const leaders = sitePoints.flatMap((point, index) => {
    return _createPolygonObstacles(
      getMobileClinicPolylinePolygons({
        points: [{ x: 490, y: 190 + index * 70 }, point],
        halfStroke: half,
      }),
      "shape",
    );
  });
  return [
    ...globe,
    ..._createRouteAndSiteMarkers(sitePoints, metrics.routeStrokeHalf),
    ...leaders,
  ];
}

function _createSlotAndPeopleObstacles(
  input: Readonly<Input>,
  personStrokeHalf: number,
): MobileClinicObstacle[] {
  const half = MOBILE_CLINIC_STROKE_HALF;
  const slotTabs: MobileClinicObstacle[] = input.slots.map((_slot, index) => {
    return {
      shape: "box",
      box: {
        xMin: 630 - half,
        xMax: 660 + half,
        yMin: 145 + index * 44 - half,
        yMax: 175 + index * 44 + half,
      },
      kind: "box",
    };
  });
  const personScale = 25 / 48;
  const peopleGlyphs: MobileClinicObstacle[] = input.people.map(
    (_person, index) => {
      const x = 62 + index * 114;
      return {
        shape: "box",
        box: {
          xMin: x - (10 + personStrokeHalf) * personScale,
          xMax: x + (10 + personStrokeHalf) * personScale,
          yMin: 418 - (21 + personStrokeHalf) * personScale,
          yMax: 418 + (25 + personStrokeHalf) * personScale,
        },
        kind: "plain",
      };
    },
  );
  return [...slotTabs, ...peopleGlyphs];
}

/** Returns all static and animated obstacles for `mobile-clinic-relocation`. */
export function getMobileClinicObstacles(
  input: Readonly<Input>,
  metrics: Readonly<MobileClinicThemeMetrics>,
  timeline: readonly MobileClinicFramePose[],
): MobileClinicObstacle[] {
  const vehicleObstacles = timeline.flatMap((pose) => {
    return _createVehiclePoseObstacles(pose, metrics.vehicleStrokeHalf);
  });
  const bookingObstacles = input.people.flatMap((person, personIndex) => {
    if (person.slotId === null) {
      return [];
    }
    const slotIndex = input.slots.findIndex((slot) => {
      return slot.id === person.slotId;
    });
    return slotIndex < 0
      ? []
      : _createOneBookingSegments(personIndex, slotIndex);
  });
  return [
    ..._createMapStaticObstacles(input, metrics),
    ...vehicleObstacles,
    ...bookingObstacles,
    ..._createSlotAndPeopleObstacles(input, metrics.personStrokeHalf),
  ];
}
