import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { KEY } from "../triagePlaces.constants";
import { PointLeader } from "./PointLeader";
import type { TriagedRow } from "../makeCoordinateTriageFromInputAndFrame";
import type { Point } from "../mapPlaces/mapPlaces.types";
import type { ReactNode } from "react";

type Props = { row: TriagedRow; frame: number; accent: string };

/** The heaviest leader that leaves the keys beside it free. */
const HEAVIEST = 3;
const POINT_RADIUS = 4;

/** Where a line from a point to a key meets the ring of the key. */
function _getRingEnd({ point, key }: Readonly<{ point: Point; key: Point }>): {
  x2: number;
  y2: number;
} {
  const distance = Math.hypot(key.x - point.x, key.y - point.y);
  const share = 1 - KEY.radius / distance;
  return {
    x2: point.x + share * (key.x - point.x),
    y2: point.y + share * (key.y - point.y),
  };
}

/**
 * The exact place of a counted row on the map, the short line to the key
 * beside it, and the leader to its row where there is room for one. Rows at
 * one place draw the same point.
 */
export function PlottedPoint({
  row,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { stroke, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const { id, onMap } = row;
  if (!onMap) {
    return null;
  }
  const { point, leader, closestKey } = onMap;
  const strokeWidth = Math.min(shapes.stroke(stroke.default), HEAVIEST);
  const line = { profile: sketch.shape, stroke: accent, strokeWidth };
  return (
    <g>
      {leader ? (
        <PointLeader {...{ row, leader, frame, strokeWidth }} color={accent} />
      ) : undefined}
      <g data-tie={id}>
        <SteadyShape
          {...line}
          shape={{
            kind: "line",
            x1: point.x,
            y1: point.y,
            ..._getRingEnd({ point, key: closestKey }),
          }}
        />
      </g>
      <g data-point={id}>
        <SteadyShape
          {...line}
          data-plotted-point={id}
          shape={{ kind: "circle", cx: point.x, cy: point.y, r: POINT_RADIUS }}
          fill={accent}
          stroke="none"
        />
      </g>
    </g>
  );
}
