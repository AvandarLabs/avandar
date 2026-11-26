import {
  CONTOUR_UNIT_HALF_STROKE,
  type ContourFramePose,
  type ContourPoint,
  type ContourThemeMetrics,
} from "../ContourSedimentRetentionTextGeometry";
import { getContourPolylinePolygons } from "./getContourPolylinePolygons";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ContourSedimentRetention.schema";

/** Exact 2D obstacle primitive with sketch and motion attribution tags. */
export type ContourObstacle =
  | Readonly<{
      shape: "box";
      box: StockObstacleBox;
      kind: "box" | "shape" | "plain";
      motion?: "travel";
    }>
  | Readonly<{
      shape: "polygon";
      points: readonly ContourPoint[];
      kind: "box" | "shape" | "plain";
      motion?: "travel";
    }>
  | Readonly<{
      shape: "circle";
      cx: number;
      cy: number;
      radius: number;
      kind: "box" | "shape" | "plain";
      motion?: "travel";
    }>;

function _createPolygonObstacles(
  polygons: ReadonlyArray<readonly ContourPoint[]>,
  kind: "box" | "shape" | "plain",
  motion?: "travel",
): ContourObstacle[] {
  return polygons.map((points) => {
    return { shape: "polygon", points, kind, motion };
  });
}

function _createBoxObstacle(
  box: StockObstacleBox,
  kind: "box" | "shape" | "plain",
  motion?: "travel",
): ContourObstacle {
  return { shape: "box", box, kind, motion };
}

function _getSlopeGroundObstacles(defaultHalf: number): ContourObstacle[] {
  const strokePolygons = getContourPolylinePolygons({
    points: [
      { x: 80, y: 200 },
      { x: 750, y: 380 },
      { x: 910, y: 380 },
      { x: 910, y: 415 },
      { x: 80, y: 415 },
    ],
    halfStroke: defaultHalf,
    closed: true,
  });
  const slopeTrapezoid: ContourObstacle = {
    shape: "polygon",
    points: [
      { x: 80, y: 200 },
      { x: 750, y: 380 },
      { x: 750, y: 415 },
      { x: 80, y: 415 },
    ],
    kind: "shape",
  };
  return [
    slopeTrapezoid,
    _createBoxObstacle({ xMin: 750, xMax: 910, yMin: 380, yMax: 415 }, "shape"),
    ..._createPolygonObstacles(strokePolygons, "shape"),
  ];
}

const EXIT_ARROW_PATHS: ReadonlyArray<readonly ContourPoint[]> = [
  [
    { x: 730, y: 355 },
    { x: 775, y: 355 },
    { x: 767, y: 348 },
  ],
  [
    { x: 775, y: 355 },
    { x: 767, y: 362 },
  ],
];

const EXIT_TRAY_POINTS: readonly ContourPoint[] = [
  { x: 765, y: 360 },
  { x: 765, y: 395 },
  { x: 910, y: 395 },
  { x: 910, y: 360 },
];

function _getSlopeExitObstacles(
  input: Readonly<Input>,
  defaultHalf: number,
): ContourObstacle[] {
  const dashedExitLine = _createBoxObstacle(
    {
      xMin: 750 - CONTOUR_UNIT_HALF_STROKE,
      xMax: 750 + CONTOUR_UNIT_HALF_STROKE,
      yMin: 280,
      yMax: 420,
    },
    "shape",
  );
  const paths = input.showExportTray
    ? [...EXIT_ARROW_PATHS, EXIT_TRAY_POINTS]
    : EXIT_ARROW_PATHS;
  const polygons = paths.flatMap((points) => {
    return getContourPolylinePolygons({ points, halfStroke: defaultHalf });
  });
  return [dashedExitLine, ..._createPolygonObstacles(polygons, "shape")];
}

function _getTreatmentDetailObstacles(
  kind: Input["intervention"]["kind"],
  x: number,
  y: number,
  metrics: ContourThemeMetrics,
): ContourObstacle[] {
  if (kind !== "vegetated-strip") {
    return [20, 43].map((offsetY) => {
      return _createBoxObstacle(
        {
          xMin: x,
          xMax: x + 24,
          yMin: y + offsetY - metrics.defaultHalf,
          yMax: y + offsetY + metrics.defaultHalf,
        },
        "shape",
        "travel",
      );
    });
  }
  const stems = [
    [
      { x: x + 12, y: y + 55 },
      { x: x + 12, y: y - 14 },
    ],
    [
      { x: x + 12, y: y + 10 },
      { x: x - 4, y: y - 10 },
    ],
    [
      { x: x + 12, y: y + 28 },
      { x: x + 32, y: y + 8 },
    ],
  ] as const;
  return _createPolygonObstacles(
    stems.flatMap((points) => {
      return getContourPolylinePolygons({
        points,
        halfStroke: metrics.emphasisHalf,
      });
    }),
    "shape",
    "travel",
  );
}

function _getStewardBodyPolygons(
  x: number,
  y: number,
  emphasisHalf: number,
): Array<readonly ContourPoint[]> {
  const bodyPolylines = [
    [
      { x: x - 35, y: y - 22 },
      { x: x - 35, y: y + 8 },
      { x: x - 45, y: y + 28 },
    ],
    [
      { x: x - 35, y: y + 8 },
      { x: x - 25, y: y + 28 },
    ],
    [
      { x: x - 35, y: y - 10 },
      { x: x - 18, y: y + 12 },
      { x, y: y + 12 },
    ],
  ] as const;
  return bodyPolylines.flatMap((points) => {
    return getContourPolylinePolygons({ points, halfStroke: emphasisHalf });
  });
}

function _getStewardObstacles(
  x: number,
  y: number,
  metrics: ContourThemeMetrics,
): ContourObstacle[] {
  const bodyPolygons = _getStewardBodyPolygons(x, y, metrics.emphasisHalf);
  return [
    {
      shape: "circle",
      cx: x - 35,
      cy: y - 30,
      radius: 8 + metrics.defaultHalf,
      kind: "shape",
      motion: "travel",
    },
    ..._createPolygonObstacles(bodyPolygons, "shape", "travel"),
    {
      shape: "circle",
      cx: x,
      cy: y + 12,
      radius: 3,
      kind: "plain",
      motion: "travel",
    },
  ];
}

function _getRibbonObstacles(
  input: Readonly<Input>,
  pose: ContourFramePose,
): ContourObstacle[] {
  const { mobilizedKg, retainedKg } = input.sediment;
  const retainedWidth = (160 * retainedKg) / mobilizedKg;
  const exportedWidth = (130 * (mobilizedKg - retainedKg)) / mobilizedKg;
  return [
    ...(retainedWidth > 0
      ? [
          _createBoxObstacle(
            {
              xMin: pose.retainedX,
              xMax: pose.retainedX + retainedWidth,
              yMin: pose.retainedY,
              yMax: pose.retainedY + pose.ribbonHeight,
            },
            "plain",
            "travel",
          ),
        ]
      : []),
    ...(exportedWidth > 0
      ? [
          _createBoxObstacle(
            {
              xMin: pose.exportedX,
              xMax: pose.exportedX + exportedWidth,
              yMin: pose.exportedY,
              yMax: pose.exportedY + pose.ribbonHeight,
            },
            "plain",
            "travel",
          ),
        ]
      : []),
  ];
}

/** Collects exact static and per-pose graphical obstacles across 180 frames. */
export function getContourObstacleBoxes(
  input: Readonly<Input>,
  timeline: readonly ContourFramePose[],
  metrics: ContourThemeMetrics,
): ContourObstacle[] {
  const unitHalf = CONTOUR_UNIT_HALF_STROKE;
  const staticObstacles = [
    ..._getSlopeGroundObstacles(metrics.defaultHalf),
    ..._getSlopeExitObstacles(input, metrics.defaultHalf),
  ];
  const dynamicObstacles = timeline.flatMap((pose) => {
    const barrierBox = _createBoxObstacle(
      {
        xMin: pose.treatmentX - unitHalf,
        xMax: pose.treatmentX + 24 + unitHalf,
        yMin: pose.treatmentY - unitHalf,
        yMax: pose.treatmentY + 65 + unitHalf,
      },
      "box",
      "travel",
    );
    return [
      barrierBox,
      ..._getTreatmentDetailObstacles(
        input.intervention.kind,
        pose.treatmentX,
        pose.treatmentY,
        metrics,
      ),
      ..._getStewardObstacles(pose.treatmentX, pose.treatmentY, metrics),
      ..._getRibbonObstacles(input, pose),
    ];
  });
  return [...staticObstacles, ...dynamicObstacles];
}
