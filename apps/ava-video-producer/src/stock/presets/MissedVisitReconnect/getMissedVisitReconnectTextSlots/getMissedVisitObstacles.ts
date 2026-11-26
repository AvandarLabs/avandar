import {
  MISSED_VISIT_OUTCOMES,
  MISSED_VISIT_STROKE_HALF,
  type MissedVisitFramePose,
  type MissedVisitObstacle,
  type MissedVisitPoint,
  type MissedVisitThemeMetrics,
} from "../MissedVisitReconnectTextGeometry";
import { getMissedVisitPolylinePolygons } from "./getMissedVisitPolylinePolygons";
import type { Input } from "../MissedVisitReconnect.schema";

function _createPolygonObstacles(
  polygons: ReadonlyArray<readonly MissedVisitPoint[]>,
  kind: "box" | "shape" | "plain",
): MissedVisitObstacle[] {
  return polygons.map((points) => {
    return { shape: "polygon", points, kind };
  });
}

function _createUnreachedMarkObstacles(
  shift: number,
  y: number,
): MissedVisitObstacle[] {
  const half = MISSED_VISIT_STROKE_HALF;
  const diagonalA = getMissedVisitPolylinePolygons({
    points: [
      { x: shift + 390, y: y - 5 },
      { x: shift + 400, y: y + 5 },
    ],
    halfStroke: half,
  });
  const diagonalB = getMissedVisitPolylinePolygons({
    points: [
      { x: shift + 390, y: y + 5 },
      { x: shift + 400, y: y - 5 },
    ],
    halfStroke: half,
  });
  return [
    ..._createPolygonObstacles(diagonalA, "shape"),
    ..._createPolygonObstacles(diagonalB, "shape"),
  ];
}

function _createOutcomePolylinePoints(
  outcome: "contacted" | "attended",
  shift: number,
  y: number,
): MissedVisitPoint[] {
  if (outcome === "contacted") {
    return [
      { x: shift + 387, y: y - 7 },
      { x: shift + 407, y: y - 7 },
      { x: shift + 407, y: y + 5 },
      { x: shift + 397, y: y + 5 },
      { x: shift + 392, y: y + 10 },
      { x: shift + 392, y: y + 5 },
      { x: shift + 387, y: y + 5 },
    ];
  }
  return [
    { x: shift + 388, y },
    { x: shift + 394, y: y + 6 },
    { x: shift + 406, y: y - 7 },
  ];
}

function _createOutcomeMarkObstacles(
  outcome: Input["cases"][number]["outcome"],
  x: number,
  y: number,
): MissedVisitObstacle[] {
  const shift = x - 395;
  const half = MISSED_VISIT_STROKE_HALF;
  if (outcome === "unreached") {
    return _createUnreachedMarkObstacles(shift, y);
  }
  if (outcome === "booked") {
    return [
      {
        shape: "box",
        box: {
          xMin: shift + 390 - half,
          xMax: shift + 405 + half,
          yMin: y - 8 - half,
          yMax: y + 8 + half,
        },
        kind: "shape",
      },
    ];
  }
  return _createPolygonObstacles(
    getMissedVisitPolylinePolygons({
      points: _createOutcomePolylinePoints(outcome, shift, y),
      halfStroke: half,
      closed: outcome === "contacted",
    }),
    "shape",
  );
}

function _createStructureObstacles(): MissedVisitObstacle[] {
  const half = MISSED_VISIT_STROKE_HALF;
  return [
    {
      shape: "box",
      box: {
        xMin: 760 - half,
        xMax: 925 + half,
        yMin: 130 - half,
        yMax: 450 + half,
      },
      kind: "shape",
    },
    ..._createPolygonObstacles(
      getMissedVisitPolylinePolygons({
        points: [
          { x: 760, y: 130 },
          { x: 925, y: 105 },
          { x: 925, y: 450 },
        ],
        halfStroke: half,
      }),
      "shape",
    ),
    {
      shape: "box",
      box: { xMin: 500 - half, xMax: 700 + half, yMin: 120, yMax: 450 + half },
      kind: "shape",
    },
  ];
}

function _createContactAttemptObstacles(
  channel: Input["cases"][number]["channel"],
  rowY: number,
): MissedVisitObstacle[] {
  const half = MISSED_VISIT_STROKE_HALF;
  const iconBox =
    channel === "phone"
      ? {
          xMin: 296 - half,
          xMax: 316 + half,
          yMin: rowY - 10 - half,
          yMax: rowY + 10 + half,
        }
      : {
          xMin: 295 - half,
          xMax: 315 + half,
          yMin: rowY - 13 - half,
          yMax: rowY + 12 + half,
        };
  return [
    { shape: "box", box: iconBox, kind: "shape" },
    {
      shape: "box",
      box: { xMin: 325, xMax: 337, yMin: rowY - half, yMax: rowY + half },
      kind: "shape",
    },
  ];
}

function _createCaseStaticObstacles(
  input: Readonly<Input>,
  metrics: Readonly<MissedVisitThemeMetrics>,
): MissedVisitObstacle[] {
  const half = MISSED_VISIT_STROKE_HALF;
  const buildingScale = 26 / 48;
  return input.cases.flatMap((item, index) => {
    const rowY = 160 + index * 48;
    return [
      {
        shape: "box",
        box: {
          xMin: 205 - (23 + metrics.defaultStrokeHalf) * buildingScale,
          xMax: 205 + (23 + metrics.defaultStrokeHalf) * buildingScale,
          yMin: rowY - (22 + metrics.defaultStrokeHalf) * buildingScale,
          yMax: rowY + (21 + metrics.defaultStrokeHalf) * buildingScale,
        },
        kind: "plain",
      },
      {
        shape: "box",
        box: {
          xMin: 266 - half,
          xMax: 284 + half,
          yMin: rowY - 12 - half,
          yMax: rowY + 10 + half,
        },
        kind: "box",
      },
      ..._createContactAttemptObstacles(item.channel, rowY),
      ..._createOutcomeMarkObstacles(item.outcome, 395, rowY),
    ];
  });
}

function _createFrameTabObstacles(
  pose: Readonly<MissedVisitFramePose>,
): MissedVisitObstacle[] {
  const half = MISSED_VISIT_STROKE_HALF;
  return pose.bookingTabX.flatMap((tabX, index): MissedVisitObstacle[] => {
    if (tabX === undefined) {
      return [];
    }
    const rowY = 160 + index * 48;
    return [
      {
        shape: "box",
        box: {
          xMin: tabX - half,
          xMax: tabX + 74 + half,
          yMin: rowY - 14 - half,
          yMax: rowY + 16 + half,
        },
        kind: "shape",
        motion: "entrance",
      },
    ];
  });
}

function _createFrameDynamicObstacles(
  input: Readonly<Input>,
  metrics: Readonly<MissedVisitThemeMetrics>,
  pose: Readonly<MissedVisitFramePose>,
): MissedVisitObstacle[] {
  const personScale = 29 / 48;
  const workerScale = 32 / 48;
  const worker: MissedVisitObstacle = {
    shape: "box",
    box: {
      xMin: 350 - (10 + metrics.personStrokeHalf) * workerScale,
      xMax: 350 + (19 + metrics.personStrokeHalf) * workerScale,
      yMin: pose.workerY - (21 + metrics.personStrokeHalf) * workerScale,
      yMax: pose.workerY + (25 + metrics.personStrokeHalf) * workerScale,
    },
    kind: "plain",
    motion: "travel",
  };
  const people = input.cases.map((item, index): MissedVisitObstacle => {
    const personX = pose.returningPersonX[index];
    const rowY = 160 + index * 48;
    return {
      shape: "box",
      box: {
        xMin: personX - (10 + metrics.personStrokeHalf) * personScale,
        xMax: personX + (10 + metrics.personStrokeHalf) * personScale,
        yMin: rowY - (21 + metrics.personStrokeHalf) * personScale,
        yMax: rowY + (25 + metrics.personStrokeHalf) * personScale,
      },
      kind: "plain",
      motion: item.outcome === "attended" ? "travel" : undefined,
    };
  });
  return [worker, ...people, ..._createFrameTabObstacles(pose)];
}

/** Returns static and animated graphic obstacles for all reconnect scenes. */
export function getMissedVisitObstacles(
  input: Readonly<Input>,
  metrics: Readonly<MissedVisitThemeMetrics>,
  timeline: readonly MissedVisitFramePose[],
): MissedVisitObstacle[] {
  const ledgerMarks = input.showOutcomeLedger
    ? MISSED_VISIT_OUTCOMES.flatMap((outcome, index) => {
        return _createOutcomeMarkObstacles(outcome, 30 + index * 230, 480);
      })
    : [];
  const dynamicObstacles = timeline.flatMap((pose) => {
    return _createFrameDynamicObstacles(input, metrics, pose);
  });
  return [
    ..._createStructureObstacles(),
    ..._createCaseStaticObstacles(input, metrics),
    ...ledgerMarks,
    ...dynamicObstacles,
  ];
}
