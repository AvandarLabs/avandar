import {
  getAidClosedPolygonObstacleBoxes,
  getAidParcelMechanismObstacles,
  getAidPolylineObstacleBoxes,
  type AidCargoPoint,
} from "./aidCargoShapeHelpers";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../AidCargoModeHandoff.schema";
import type {
  AidCargoFramePose,
  AidCargoThemeMetrics,
} from "../AidCargoModeHandoffTextGeometry";

const CARRIER_Y = 335;
const GROUND_LINE_BOX: StockObstacleBox = {
  xMin: 40,
  xMax: 920,
  yMin: 379.5,
  yMax: 380.5,
};

function _shiftPoints(
  points: readonly AidCargoPoint[],
  carrierX: number,
): AidCargoPoint[] {
  return points.map((point) => {
    return { x: carrierX + point.x, y: CARRIER_Y + point.y };
  });
}

function _getPersonObstacle(
  metrics: Readonly<AidCargoThemeMetrics>,
): StockObstacleBox {
  const scale = 36 / 48;
  const stroke = metrics.personStrokeHalf;
  return {
    xMin: 910 + (-10 - stroke) * scale,
    xMax: 910 + (19 + stroke) * scale,
    yMin: 330 + (-21 - stroke) * scale,
    yMax: 330 + (25 + stroke) * scale,
  };
}

function _getBoatObstacles(
  carrierX: number,
  strokeHalf: number,
): StockObstacleBox[] {
  const hull = getAidClosedPolygonObstacleBoxes(
    _shiftPoints(
      [
        { x: -100, y: -15 },
        { x: 100, y: -15 },
        { x: 75, y: 20 },
        { x: -75, y: 20 },
      ],
      carrierX,
    ),
    strokeHalf,
  );
  const cabin = getAidPolylineObstacleBoxes(
    _shiftPoints(
      [
        { x: -90, y: -15 },
        { x: -90, y: -46 },
        { x: -55, y: -46 },
        { x: -55, y: -15 },
      ],
      carrierX,
    ),
    strokeHalf,
  );
  // Analytical quadratic Bezier wave extrema: peaks y=25, troughs y=35.
  const wave: StockObstacleBox = {
    xMin: carrierX - 115.5,
    xMax: carrierX + 120.5,
    yMin: CARRIER_Y + 24.5,
    yMax: CARRIER_Y + 35.5,
  };
  return [...hull, ...cabin, wave];
}

function _getTruckObstacles(
  carrierX: number,
  strokeHalf: number,
): StockObstacleBox[] {
  const body = getAidClosedPolygonObstacleBoxes(
    _shiftPoints(
      [
        { x: -100, y: -17 },
        { x: 62, y: -17 },
        { x: 62, y: -39 },
        { x: 84, y: -39 },
        { x: 105, y: -17 },
        { x: 105, y: 10 },
        { x: -100, y: 10 },
      ],
      carrierX,
    ),
    strokeHalf,
  );
  return [
    ...body,
    {
      xMin: carrierX - 84.5,
      xMax: carrierX - 59.5,
      yMin: CARRIER_Y + 0.5,
      yMax: CARRIER_Y + 25.5,
    },
    {
      xMin: carrierX + 64.5,
      xMax: carrierX + 89.5,
      yMin: CARRIER_Y + 0.5,
      yMax: CARRIER_Y + 25.5,
    },
  ];
}

function _getCargoBikeWheels(carrierX: number): StockObstacleBox[] {
  return [
    {
      xMin: carrierX - 88.5,
      xMax: carrierX - 63.5,
      yMin: CARRIER_Y + 2.5,
      yMax: CARRIER_Y + 27.5,
    },
    {
      xMin: carrierX + 87.5,
      xMax: carrierX + 112.5,
      yMin: CARRIER_Y + 2.5,
      yMax: CARRIER_Y + 27.5,
    },
  ];
}

function _getCargoBikeObstacles(
  carrierX: number,
  strokeHalf: number,
): StockObstacleBox[] {
  const cargoBed: StockObstacleBox = {
    xMin: carrierX - 100 - strokeHalf,
    xMax: carrierX + 58 + strokeHalf,
    yMin: CARRIER_Y - 17 - strokeHalf,
    yMax: CARRIER_Y + 6 + strokeHalf,
  };
  const frame = getAidPolylineObstacleBoxes(
    _shiftPoints(
      [
        { x: 60, y: 10 },
        { x: 80, y: -20 },
        { x: 100, y: 10 },
        { x: 60, y: 10 },
      ],
      carrierX,
    ),
    strokeHalf,
  );
  const topBar: StockObstacleBox = {
    xMin: carrierX + 80,
    xMax: carrierX + 95,
    yMin: CARRIER_Y - 20 - strokeHalf,
    yMax: CARRIER_Y - 20 + strokeHalf,
  };
  const handlebar: StockObstacleBox = {
    xMin: carrierX + 91,
    xMax: carrierX + 103,
    yMin: CARRIER_Y - 26 - strokeHalf,
    yMax: CARRIER_Y - 26 + strokeHalf,
  };
  return [
    cargoBed,
    ...frame,
    topBar,
    handlebar,
    ..._getCargoBikeWheels(carrierX),
  ];
}

function _getCarrierObstacles(
  mode: Input["carriers"][number]["mode"],
  carrierX: number,
  strokeHalf: number,
): StockObstacleBox[] {
  if (mode === "boat") {
    return _getBoatObstacles(carrierX, strokeHalf);
  }
  if (mode === "truck") {
    return _getTruckObstacles(carrierX, strokeHalf);
  }
  return _getCargoBikeObstacles(carrierX, strokeHalf);
}

/**
 * Collects worker, ground line, carrier, parcel, and handling-mechanism
 * obstacle boxes painted in viewBox coordinates at one loop frame.
 */
export function getAidCargoObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<AidCargoFramePose>,
  metrics: Readonly<AidCargoThemeMetrics>,
): StockObstacleBox[] {
  const strokeHalf = metrics.defaultStrokeHalf;
  const carrierBoxes = input.carriers.flatMap((carrier, index) => {
    return _getCarrierObstacles(
      carrier.mode,
      pose.carrierXs[index],
      strokeHalf,
    );
  });
  const parcelBoxes = pose.parcels.flatMap((parcel) => {
    return [
      {
        xMin: parcel.x - 18 - strokeHalf,
        xMax: parcel.x + 18 + strokeHalf,
        yMin: parcel.y - 18 - strokeHalf,
        yMax: parcel.y + 18 + strokeHalf,
      },
      ...getAidParcelMechanismObstacles(parcel, strokeHalf),
    ];
  });
  return [
    _getPersonObstacle(metrics),
    GROUND_LINE_BOX,
    ...carrierBoxes,
    ...parcelBoxes,
  ];
}
