import { createShadeMiterJoinObstacle } from "./createShadeMiterJoinObstacle";
import type { Input } from "../StreetShadeInstallation.schema";
import type {
  ShadeFramePose,
  ShadeInstallationAnchor,
  ShadeThemeMetrics,
} from "../StreetShadeInstallationTextGeometry";
import type { ShadeObstacle } from "./clearShadeObstacleBands";

type ShadePosesObstacleOptions = {
  input: Readonly<Input>;
  anchors: readonly ShadeInstallationAnchor[];
  poses: readonly ShadeFramePose[];
  metrics: Readonly<ShadeThemeMetrics>;
};

function _getCanopyObstacles(
  x: number,
  y: number,
  width: number,
  unitHalf: number,
): ShadeObstacle[] {
  const leftX = Math.min(x, x + width);
  const rightX = Math.max(x, x + width);
  const bodyObstacle: ShadeObstacle = {
    shape: "box",
    box: {
      xMin: leftX - unitHalf,
      xMax: rightX + unitHalf,
      yMin: y + 1 - unitHalf,
      yMax: y + 29 + unitHalf,
    },
    kind: "shape",
    motions: ["travel"],
  };
  const joinVertex = { x: x + width, y: y + 18 };
  const joinMiter = createShadeMiterJoinObstacle({
    vertex: joinVertex,
    incomingDirection: {
      x: x + width / 2 - joinVertex.x,
      y: y - 16 - joinVertex.y,
    },
    outgoingDirection: {
      x: x + width / 2 - joinVertex.x,
      y: y + 40 - joinVertex.y,
    },
    halfStroke: unitHalf,
    kind: "shape",
    motions: ["travel"],
  });
  return [bodyObstacle, ...joinMiter];
}

function _createOneInstallationObstacles(
  anchor: Readonly<ShadeInstallationAnchor>,
  width: number,
  metrics: Readonly<ShadeThemeMetrics>,
): ShadeObstacle[] {
  if (Math.abs(width) <= 1e-9) {
    return [];
  }
  const { hairlineHalf, unitHalf } = metrics;
  const footprintObstacles: ShadeObstacle[] =
    width > 0
      ? [
          {
            shape: "box",
            box: {
              xMin: anchor.x - hairlineHalf,
              xMax: anchor.x + width + hairlineHalf,
              yMin: anchor.y - hairlineHalf,
              yMax: anchor.y + 36 + hairlineHalf,
            },
            kind: "box",
            motions: ["travel"],
          },
        ]
      : [];
  const structureObstacles: ShadeObstacle[] =
    anchor.kind === "awning"
      ? [
          {
            shape: "box",
            box: {
              xMin: Math.min(anchor.x, anchor.x + width) - unitHalf,
              xMax: Math.max(anchor.x, anchor.x + width) + unitHalf,
              yMin: anchor.y - unitHalf,
              yMax: anchor.y + 18,
            },
            kind: "shape",
            motions: ["travel"],
          },
        ]
      : _getCanopyObstacles(anchor.x, anchor.y, width, unitHalf);
  return [...footprintObstacles, ...structureObstacles];
}

function _getStaticShadeObstacles(
  input: Readonly<Input>,
  unitHalf: number,
): ShadeObstacle[] {
  const groundObstacles: ShadeObstacle[] = input.zones.map((_zone, index) => {
    const y = 165 + index * 65;
    return {
      shape: "box",
      box: {
        xMin: 285 - unitHalf,
        xMax: 885 + unitHalf,
        yMin: y - unitHalf,
        yMax: y + 36 + unitHalf,
      },
      kind: "box",
      motions: [],
    };
  });
  const swatchObstacles: ShadeObstacle[] = input.installations.map(
    (_item, index) => {
      const x = 45 + index * 225;
      return {
        shape: "box",
        box: { xMin: x, xMax: x + 14, yMin: 420, yMax: 434 },
        kind: "static",
        motions: [],
      };
    },
  );
  return [...groundObstacles, ...swatchObstacles];
}

/**
 * Returns deduplicated static and per-pose dynamic obstacles across `poses`
 * in `street-shade-installation`.
 */
export function getShadeObstaclesForPoses(
  options: Readonly<ShadePosesObstacleOptions>,
): ShadeObstacle[] {
  const { input, anchors, poses, metrics } = options;
  if (poses.length === 0) {
    return [];
  }
  const seenKeys = new Set<string>();
  const dynamicObstacles = poses.flatMap((pose) => {
    const key = pose.installationWidths
      .map((width) => {
        return width.toFixed(4);
      })
      .join(",");
    if (seenKeys.has(key)) {
      return [];
    }
    seenKeys.add(key);
    return anchors.flatMap((anchor) => {
      return _createOneInstallationObstacles(
        anchor,
        pose.installationWidths[anchor.index],
        metrics,
      );
    });
  });
  return [
    ..._getStaticShadeObstacles(input, metrics.unitHalf),
    ...dynamicObstacles,
  ];
}
