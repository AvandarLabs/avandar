import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../AidCargoModeHandoff.schema";
import type {
  AidCargoFramePose,
  AidCargoParcelPose,
  AidCargoThemeMetrics,
} from "../AidCargoModeHandoffTextGeometry";

const CARRIER_Y = 335;
const GROUND_LINE_BOX: StockObstacleBox = {
  xMin: 40,
  xMax: 920,
  yMin: 379.5,
  yMax: 380.5,
};
const BOAT_HULL_DX = 25;
const BOAT_HULL_DY = 35;
const BOAT_HULL_EDGE = Math.hypot(BOAT_HULL_DX, BOAT_HULL_DY);
const BIKE_FRAME_SIN_HALF = 20 / Math.hypot(20, 30);
const DIAG_STROKE_HALF = 0.5 / Math.SQRT2;

const SYMBOL_BOXES: Readonly<
  Record<Input["parcels"][number]["symbol"], StockObstacleBox>
> = {
  grain: {
    xMin: -14 - DIAG_STROKE_HALF,
    xMax: -4 + DIAG_STROKE_HALF,
    yMin: -11 - DIAG_STROKE_HALF,
    yMax: 0,
  },
  blanket: {
    xMin: -14.5,
    xMax: -3.5,
    yMin: -10.5,
    yMax: 0.5,
  },
  tool: {
    xMin: -13 - DIAG_STROKE_HALF,
    xMax: -1 + DIAG_STROKE_HALF,
    yMin: -12 - DIAG_STROKE_HALF,
    yMax: DIAG_STROKE_HALF,
  },
};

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
  const miterX = (strokeHalf * (BOAT_HULL_DX + BOAT_HULL_EDGE)) / BOAT_HULL_DY;
  return [
    {
      xMin: carrierX - 100 - miterX,
      xMax: carrierX + 100 + miterX,
      yMin: CARRIER_Y - 46 - strokeHalf,
      yMax: CARRIER_Y + 20 + strokeHalf,
    },
    // Analytical quadratic Bezier wave extrema: peaks y=25, troughs y=35.
    {
      xMin: carrierX - 115.5,
      xMax: carrierX + 120.5,
      yMin: CARRIER_Y + 24.5,
      yMax: CARRIER_Y + 35.5,
    },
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
    return [
      {
        xMin: carrierX - 100 - strokeHalf,
        xMax: carrierX + 105 + strokeHalf,
        yMin: CARRIER_Y - 39 - strokeHalf,
        yMax: CARRIER_Y + 25.5,
      },
    ];
  }
  const apexTop = Math.min(
    -26 - strokeHalf,
    -20 - strokeHalf / BIKE_FRAME_SIN_HALF,
  );
  return [
    {
      xMin: carrierX - 100 - strokeHalf,
      xMax: carrierX + 112.5,
      yMin: CARRIER_Y + apexTop,
      yMax: CARRIER_Y + 27.5,
    },
  ];
}

function _getParcelMechanismObstacles(
  parcel: Readonly<AidCargoParcelPose>,
  strokeHalf: number,
): StockObstacleBox[] {
  if (parcel.mechanism === "hoist") {
    return [
      {
        xMin: parcel.x - strokeHalf,
        xMax: parcel.x + strokeHalf,
        yMin: 175,
        yMax: parcel.y - 17,
      },
    ];
  }
  if (parcel.mechanism === "handcart") {
    return [
      {
        xMin: parcel.x - 20 - strokeHalf,
        xMax: parcel.x + 25 + strokeHalf,
        yMin: parcel.y + 10 - strokeHalf,
        yMax: parcel.y + 29,
      },
    ];
  }
  return [];
}

/** Returns the local symbol obstacle box inside one parcel body. */
export function getAidParcelSymbolObstacle(
  symbol: Input["parcels"][number]["symbol"],
): StockObstacleBox {
  return SYMBOL_BOXES[symbol];
}

/**
 * Returns foreground parcel body and mechanism obstacles from later-painted
 * parcels shifted into the target parcel's local coordinate frame.
 */
export function getAidForegroundParcelObstaclesForPose(
  pose: Readonly<AidCargoFramePose>,
  parcelIndex: number,
  metrics: Readonly<AidCargoThemeMetrics>,
): StockObstacleBox[] {
  const target = pose.parcels[parcelIndex];
  const strokeHalf = metrics.defaultStrokeHalf;
  return pose.parcels.slice(parcelIndex + 1).flatMap((foreground) => {
    const bodyBox: StockObstacleBox = {
      xMin: foreground.x - 18 - strokeHalf - target.x,
      xMax: foreground.x + 18 + strokeHalf - target.x,
      yMin: foreground.y - 18 - strokeHalf - target.y,
      yMax: foreground.y + 18 + strokeHalf - target.y,
    };
    const mechanismBoxes = _getParcelMechanismObstacles(
      foreground,
      strokeHalf,
    ).map((box) => {
      return {
        xMin: box.xMin - target.x,
        xMax: box.xMax - target.x,
        yMin: box.yMin - target.y,
        yMax: box.yMax - target.y,
      };
    });
    return [bodyBox, ...mechanismBoxes];
  });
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
      ..._getParcelMechanismObstacles(parcel, strokeHalf),
    ];
  });
  return [
    _getPersonObstacle(metrics),
    GROUND_LINE_BOX,
    ...carrierBoxes,
    ...parcelBoxes,
  ];
}
