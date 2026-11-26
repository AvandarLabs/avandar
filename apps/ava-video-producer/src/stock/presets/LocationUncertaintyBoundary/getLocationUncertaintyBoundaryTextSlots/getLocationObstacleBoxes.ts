import {
  LOCATION_UNIT_HALF_STROKE,
  getLocationPolylineBox,
  type LocationFramePose,
  type LocationThemeMetrics,
} from "../LocationUncertaintyBoundaryTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { getAssignmentsFromLocations } from "../getAssignmentsFromLocations";
import type { Input } from "../LocationUncertaintyBoundary.schema";

type LocationAssignment = ReturnType<
  typeof getAssignmentsFromLocations
>[number];

type LocationObstacleContext = {
  input: Readonly<Input>;
  assignments: readonly LocationAssignment[];
  possibleDistricts: ReadonlySet<number>;
  focusedIndex: number;
  metrics: LocationThemeMetrics;
};

function _getDistrictBoxes(
  context: Readonly<LocationObstacleContext>,
  pose: Readonly<LocationFramePose>,
): StockObstacleBox[] {
  const { input, possibleDistricts, metrics } = context;
  const unitHalf = LOCATION_UNIT_HALF_STROKE;
  return input.districts.flatMap((district, index) => {
    const isPossible = possibleDistricts.has(index);
    const deltaY = isPossible ? -8 * pose.lift : 0;
    const polygonPoints = district.polygon.map(([px, py]) => {
      return { x: 50 + px * 3.6, y: 140 + py * 3.6 };
    });
    const connectorY = 120 + index * 40 + deltaY;
    const connectorBox = getLocationPolylineBox(
      [polygonPoints[0], { x: 430, y: connectorY }, { x: 474, y: connectorY }],
      metrics.connectorHalf,
      false,
    );
    const markY = 124 + index * 40 + deltaY;
    const markBox = isPossible
      ? getLocationPolylineBox(
          [
            { x: 918, y: markY },
            { x: 922, y: markY + 4 },
            { x: 930, y: markY - 6 },
          ],
          metrics.defaultHalf,
          false,
        )
      : {
          xMin: 918,
          xMax: 930,
          yMin: markY - metrics.defaultHalf,
          yMax: markY + metrics.defaultHalf,
        };
    return [
      getLocationPolylineBox(polygonPoints, unitHalf, true),
      connectorBox,
      markBox,
    ];
  });
}

function _getPinAndFootprintBoxes(
  context: Readonly<LocationObstacleContext>,
  pose: Readonly<LocationFramePose>,
  location: Readonly<LocationAssignment>,
  isFocused: boolean,
): StockObstacleBox[] {
  const { input, metrics } = context;
  const x = 50 + location.x * 3.6;
  const y = 140 + location.y * 3.6;
  const radius = location.radius * 3.6 * pose.footprintRamp;
  const footprintBox: StockObstacleBox[] =
    (isFocused || input.showOtherFootprints) && radius > 0
      ? [
          {
            xMin: x - radius - metrics.outlineHalf,
            xMax: x + radius + metrics.outlineHalf,
            yMin: y - radius - metrics.outlineHalf,
            yMax: y + radius + metrics.outlineHalf,
          },
        ]
      : [];
  const pinRadius = isFocused ? 5 + metrics.defaultHalf : 3;
  return [
    ...footprintBox,
    {
      xMin: x - pinRadius,
      xMax: x + pinRadius,
      yMin: y - pinRadius,
      yMax: y + pinRadius,
    },
  ];
}

function _getOneLocationBoxes(
  context: Readonly<LocationObstacleContext>,
  pose: Readonly<LocationFramePose>,
  location: Readonly<LocationAssignment>,
  index: number,
): StockObstacleBox[] {
  const isFocused = index === context.focusedIndex;
  const x = 50 + location.x * 3.6;
  const y = 140 + location.y * 3.6;
  const connectorBox = getLocationPolylineBox(
    [
      { x, y },
      { x: 420, y: 328 + index * 31 },
      { x: 440, y: 328 + index * 31 },
    ],
    isFocused ? context.metrics.defaultHalf : context.metrics.connectorHalf,
    false,
  );
  const bracketX = location.district < 0 ? 850 + 30 * pose.bracketRamp : 850;
  const bracketY = 318 + index * 31;
  const bracketBox = getLocationPolylineBox(
    [
      { x: bracketX, y: bracketY },
      { x: bracketX + 12, y: bracketY },
      { x: bracketX + 12, y: bracketY + 20 },
      { x: bracketX, y: bracketY + 20 },
    ],
    LOCATION_UNIT_HALF_STROKE,
    false,
  );
  return [
    ..._getPinAndFootprintBoxes(context, pose, location, isFocused),
    connectorBox,
    bracketBox,
  ];
}

/** Shifts obstacle boxes vertically by `offsetY` for moving slot frames. */
export function shiftLocationObstaclesY(
  obstacles: readonly StockObstacleBox[],
  offsetY: number,
): StockObstacleBox[] {
  if (offsetY === 0) {
    return [...obstacles];
  }
  return obstacles.map((box) => {
    return {
      xMin: box.xMin,
      xMax: box.xMax,
      yMin: box.yMin + offsetY,
      yMax: box.yMax + offsetY,
    };
  });
}

/** Collects painted map, district, pin, and bracket obstacles at `pose`. */
export function getLocationObstacleBoxes(
  context: Readonly<LocationObstacleContext>,
  pose: Readonly<LocationFramePose>,
  includeFocusedBox: boolean,
): StockObstacleBox[] {
  const half = LOCATION_UNIT_HALF_STROKE;
  const mapFrame: StockObstacleBox = {
    xMin: 50 - half,
    xMax: 410 + half,
    yMin: 140 - half,
    yMax: 500 + half,
  };
  const focusedBox: StockObstacleBox[] = includeFocusedBox
    ? [
        {
          xMin: 472 - context.metrics.defaultHalf,
          xMax: 842 + context.metrics.defaultHalf,
          yMin: 315 + context.focusedIndex * 31 - context.metrics.defaultHalf,
          yMax: 340 + context.focusedIndex * 31 + context.metrics.defaultHalf,
        },
      ]
    : [];
  const locationBoxes = context.assignments.flatMap((location, index) => {
    return _getOneLocationBoxes(context, pose, location, index);
  });
  return [
    mapFrame,
    ...focusedBox,
    ..._getDistrictBoxes(context, pose),
    ...locationBoxes,
  ];
}
