import { createParcelSegmentQuad } from "./clearParcelObstacleBands";
import type { Input } from "../ParcelSetbackInset.schema";
import type {
  FootprintBox,
  ParcelFramePose,
  ParcelMotionKind,
  ParcelObstacle,
  ParcelThemeMetrics,
} from "../ParcelSetbackInsetTextGeometry";

type ParcelObstacleOptions = {
  input: Readonly<Input>;
  timeline: readonly ParcelFramePose[];
  metrics: Readonly<ParcelThemeMetrics>;
};

const STATIC_MOTIONS: readonly ParcelMotionKind[] = [];
const TRAVEL_MOTIONS: readonly ParcelMotionKind[] = ["travel"];
const FOOTPRINT_MOTIONS: readonly ParcelMotionKind[] = ["travel", "reveal"];

function _createRectObstacle(
  rect: Readonly<FootprintBox>,
  halfStroke: number,
  motions: readonly ParcelMotionKind[],
): ParcelObstacle {
  return {
    shape: "box",
    kind: "box",
    motions,
    box: {
      xMin: rect.x - halfStroke,
      xMax: rect.x + rect.width + halfStroke,
      yMin: rect.y - halfStroke,
      yMax: rect.y + rect.height + halfStroke,
    },
  };
}

function _createTickObstacles(
  rect: Readonly<FootprintBox>,
  side: "outside" | "inside",
  tickHalf: number,
  motions: readonly ParcelMotionKind[],
): ParcelObstacle[] {
  const offset = side === "outside" ? -9 : 3;
  const capRadius = Math.max(4, tickHalf);
  return [
    {
      shape: "box",
      kind: "shape",
      motions,
      box: {
        xMin: rect.x - tickHalf,
        xMax: rect.x + rect.width + tickHalf,
        yMin: rect.y + offset - capRadius,
        yMax: rect.y + offset + capRadius,
      },
    },
    {
      shape: "box",
      kind: "shape",
      motions,
      box: {
        xMin: rect.x + offset - capRadius,
        xMax: rect.x + offset + capRadius,
        yMin: rect.y - tickHalf,
        yMax: rect.y + rect.height + tickHalf,
      },
    },
  ];
}

function _getStaticParcelObstacles(
  input: Readonly<Input>,
  firstPose: Readonly<ParcelFramePose>,
  metrics: Readonly<ParcelThemeMetrics>,
): ParcelObstacle[] {
  return firstPose.parcels.flatMap((geometry, index) => {
    const leaderQuad = createParcelSegmentQuad(
      { x: geometry.original.x, y: geometry.original.y },
      { x: 620, y: 168 + index * 140 },
      metrics.leaderHalf,
    );
    const leaderObstacle: ParcelObstacle[] =
      leaderQuad.length > 0
        ? [
            {
              shape: "polygon",
              kind: "shape",
              motions: STATIC_MOTIONS,
              points: leaderQuad,
            },
          ]
        : [];
    return [
      _createRectObstacle(
        geometry.original,
        metrics.outlineHalf,
        STATIC_MOTIONS,
      ),
      ...leaderObstacle,
      ...(input.showDimensions
        ? _createTickObstacles(
            geometry.original,
            "outside",
            metrics.tickHalf,
            STATIC_MOTIONS,
          )
        : []),
    ];
  });
}

function _getPoseDynamicObstacles(
  input: Readonly<Input>,
  pose: Readonly<ParcelFramePose>,
  metrics: Readonly<ParcelThemeMetrics>,
): ParcelObstacle[] {
  const insetMotions =
    input.setback === 0 || pose.progress === 0
      ? STATIC_MOTIONS
      : TRAVEL_MOTIONS;
  const insetObstacles = pose.parcels.flatMap((geometry) => {
    if (geometry.inset.width <= 0 || geometry.inset.height <= 0) {
      return [];
    }
    return [
      _createRectObstacle(geometry.inset, metrics.outlineHalf, insetMotions),
      ...(input.showDimensions
        ? _createTickObstacles(
            geometry.inset,
            "inside",
            metrics.tickHalf,
            insetMotions,
          )
        : []),
    ];
  });
  if (pose.footprintOpacity <= 0) {
    return insetObstacles;
  }
  return [
    ...insetObstacles,
    _createRectObstacle(pose.footprint, metrics.defaultHalf, FOOTPRINT_MOTIONS),
    ...(input.showDimensions
      ? _createTickObstacles(
          pose.footprint,
          "inside",
          metrics.tickHalf,
          FOOTPRINT_MOTIONS,
        )
      : []),
  ];
}

/**
 * Returns every static and animated obstacle for `parcel-setback-inset` across
 * the 180-frame timeline, tagged by sketch and motion source.
 */
export function getParcelObstacleBoxes({
  input,
  timeline,
  metrics,
}: Readonly<ParcelObstacleOptions>): ParcelObstacle[] {
  const firstPose = timeline[0];
  if (!firstPose) {
    return [];
  }
  return [
    ..._getStaticParcelObstacles(input, firstPose, metrics),
    ...timeline.flatMap((pose) => {
      return _getPoseDynamicObstacles(input, pose, metrics);
    }),
  ];
}
