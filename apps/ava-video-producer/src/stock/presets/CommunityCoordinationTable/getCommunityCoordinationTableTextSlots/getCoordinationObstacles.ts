import {
  COORDINATION_UNIT_HALF_STROKE,
  getCoordinationOpenPlaces,
  type CoordinationFramePose,
  type CoordinationMarkerPoint,
  type CoordinationThemeMetrics,
} from "../CommunityCoordinationTableTextGeometry";
import { getCoordinationPolylineObstacles } from "./getCoordinationPolylineObstacles";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../CommunityCoordinationTable.schema";

/** Obstacle box tagged with its rough-geometry and travel-motion category. */
export type CoordinationObstacle = StockObstacleBox &
  Readonly<{
    kind: "box" | "shape" | "static";
    isTravel?: boolean;
  }>;

/** Static obstacle collections shared across coordination text slots. */
export type CoordinationObstacleSet = {
  tableSurface: CoordinationObstacle;
  placeCircles: readonly CoordinationObstacle[];
  placeCards: readonly CoordinationObstacle[];
  placeConnectors: readonly CoordinationObstacle[];
  teamLegendMarkers: readonly CoordinationObstacle[];
  teamAssignmentShapes: readonly CoordinationObstacle[];
  openPlaceCircles: readonly CoordinationObstacle[];
};

function _tag(
  box: StockObstacleBox,
  kind: CoordinationObstacle["kind"],
  isTravel = false,
): CoordinationObstacle {
  return isTravel ? { ...box, kind, isTravel: true } : { ...box, kind };
}

function _getPersonGlyphBox(
  x: number,
  y: number,
  size: number,
  role: "facilitator" | "worker",
  personStroke: number,
  isTravel = false,
): CoordinationObstacle {
  const scale = size / 48;
  const half = personStroke / 2;
  const maxLocalX = role === "facilitator" ? 25 : 19;
  return _tag(
    {
      xMin: x + (-10 - half) * scale,
      xMax: x + (maxLocalX + half) * scale,
      yMin: y + (-21 - half) * scale,
      yMax: y + (25 + half) * scale,
    },
    "static",
    isTravel,
  );
}

function _getCircleBox(
  cx: number,
  cy: number,
  radius: number,
): CoordinationObstacle {
  const outer = radius + COORDINATION_UNIT_HALF_STROKE;
  return _tag(
    {
      xMin: cx - outer,
      xMax: cx + outer,
      yMin: cy - outer,
      yMax: cy + outer,
    },
    "shape",
  );
}

function _getPlaceStaticObstacles(
  input: Readonly<Input>,
  metrics: Readonly<CoordinationThemeMetrics>,
): Pick<
  CoordinationObstacleSet,
  "placeCircles" | "placeCards" | "placeConnectors"
> {
  const unit = COORDINATION_UNIT_HALF_STROKE;
  return {
    placeCircles: input.places.map((_place, index) => {
      return _getCircleBox(25, 116 + 108 * index, 9);
    }),
    placeCards: input.places.map((_place, index) => {
      const top = 158 + 108 * index;
      return _tag(
        {
          xMin: 36 - unit,
          xMax: 320 + unit,
          yMin: top - unit,
          yMax: top + 54 + unit,
        },
        "box",
      );
    }),
    placeConnectors: input.places.flatMap((place, index) => {
      const rowY = 120 + 108 * index;
      return getCoordinationPolylineObstacles(
        [
          { x: 322, y: rowY },
          { x: 330, y: rowY },
          { x: 340 + place.x * 270, y: 160 + place.y * 280 },
        ],
        metrics.outlineHalf,
      ).map((box) => {
        return _tag(box, "shape");
      });
    }),
  };
}

function _getTeamStaticObstacles(
  input: Readonly<Input>,
): Pick<
  CoordinationObstacleSet,
  "teamLegendMarkers" | "teamAssignmentShapes" | "openPlaceCircles"
> {
  const unit = COORDINATION_UNIT_HALF_STROKE;
  return {
    teamLegendMarkers: input.teams.map((_team, index) => {
      const top = 116 + 100 * index;
      return _tag(
        {
          xMin: 634 - unit,
          xMax: 650 + unit,
          yMin: top - unit,
          yMax: top + 18 + unit,
        },
        "box",
      );
    }),
    teamAssignmentShapes: input.teams.flatMap((_team, index) => {
      const rowY = 130 + 100 * index;
      return [
        _tag(
          {
            xMin: 639 - unit,
            xMax: 645 + unit,
            yMin: rowY + 9 - unit,
            yMax: rowY + 23 + unit,
          },
          "shape",
        ),
        _getCircleBox(642, rowY + 43, 9),
      ];
    }),
    openPlaceCircles: input.showUnassignedRequests
      ? getCoordinationOpenPlaces(input).map((_entry, ordinal) => {
          return _getCircleBox(25 + ordinal * 460, 82, 9);
        })
      : [],
  };
}

function _getRepresentativeObstacles(
  pose: Readonly<CoordinationFramePose>,
  metrics: Readonly<CoordinationThemeMetrics>,
): CoordinationObstacle[] {
  const arm = getCoordinationPolylineObstacles(
    [
      { x: 350, y: 485 },
      { x: (350 + pose.handX) / 2, y: pose.handY + 24 },
      { x: pose.handX, y: pose.handY },
    ],
    metrics.emphasisHalf,
  ).map((box) => {
    return _tag(box, "shape", true);
  });
  return [
    _getPersonGlyphBox(350, 485, 40, "facilitator", metrics.personStroke),
    ...arm,
    _tag(
      {
        xMin: pose.handX - 3,
        xMax: pose.handX + 3,
        yMin: pose.handY - 3,
        yMax: pose.handY + 3,
      },
      "static",
      true,
    ),
  ];
}

function _getHandlerObstacles(
  pose: Readonly<CoordinationFramePose>,
  metrics: Readonly<CoordinationThemeMetrics>,
): CoordinationObstacle[] {
  const arm = getCoordinationPolylineObstacles(
    [
      { x: pose.bodyX, y: pose.bodyY },
      { x: pose.bodyX - 12, y: pose.teamHandY + 12 },
      { x: pose.teamHandX, y: pose.teamHandY },
    ],
    metrics.emphasisHalf,
  ).map((box) => {
    return _tag(box, "shape", true);
  });
  return [
    _getPersonGlyphBox(
      pose.bodyX,
      pose.bodyY,
      36,
      "worker",
      metrics.personStroke,
      true,
    ),
    ...arm,
    _tag(
      {
        xMin: pose.teamHandX - 3,
        xMax: pose.teamHandX + 3,
        yMin: pose.teamHandY - 3,
        yMax: pose.teamHandY + 3,
      },
      "static",
      true,
    ),
  ];
}

/** Returns outer stroked bounds for one map team marker at a given point. */
export function getCoordinationTeamMarkerOuterBox(
  markerStyle: Input["markerStyle"],
  point: Readonly<CoordinationMarkerPoint>,
  defaultHalf: number,
): CoordinationObstacle {
  if (markerStyle === "flags") {
    return _tag(
      {
        xMin: point.x - 6 - defaultHalf,
        xMax: point.x + 7 + defaultHalf,
        yMin: point.y - 9 - defaultHalf,
        yMax: Math.max(point.y + 9, point.y + 7 + defaultHalf),
      },
      "shape",
      point.moved,
    );
  }
  return _tag(
    {
      xMin: point.x - 7 - defaultHalf,
      xMax: point.x + 7 + defaultHalf,
      yMin: point.y - 9 - defaultHalf,
      yMax: point.y + 9 + defaultHalf,
    },
    "box",
    point.moved,
  );
}

/** Returns static graphic obstacles shared across coordination text slots. */
export function getCoordinationStaticObstacles(
  input: Readonly<Input>,
  metrics: Readonly<CoordinationThemeMetrics>,
): CoordinationObstacleSet {
  return {
    tableSurface: _tag(
      {
        xMin: 330 - metrics.emphasisHalf,
        xMax: 630 + metrics.emphasisHalf,
        yMin: 135 - metrics.emphasisHalf,
        yMax: 490 + metrics.emphasisHalf,
      },
      "box",
    ),
    ..._getPlaceStaticObstacles(input, metrics),
    ..._getTeamStaticObstacles(input),
  };
}

/** Returns actor and marker obstacles active across a slice of frames. */
export function getCoordinationDynamicObstacles(
  input: Readonly<Input>,
  metrics: Readonly<CoordinationThemeMetrics>,
  poses: readonly CoordinationFramePose[],
): CoordinationObstacle[] {
  return poses.flatMap((pose) => {
    const markers = pose.markers.map((point) => {
      return getCoordinationTeamMarkerOuterBox(
        input.markerStyle,
        point,
        metrics.defaultHalf,
      );
    });
    return [
      ..._getRepresentativeObstacles(pose, metrics),
      ..._getHandlerObstacles(pose, metrics),
      ...markers,
    ];
  });
}
