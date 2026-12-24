import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useConvoyStrokes } from "./useConvoyStrokes";
import type { ConvoyJourney } from "./getConvoyJourneyFromInputAndFrame";
import type { ConvoyPose } from "./getConvoyPath";
import type { ReactNode } from "react";

type Props = {
  journey: Pick<ConvoyJourney, "x" | "y" | "pose" | "phase">;
  vehicle: "truck" | "cargo-bike";
  accent: string;
};
const VEHICLE_OUTLINES: { truck: number[][][]; "cargo-bike": number[][][] } = {
  truck: [
    [
      [-21, -15],
      [5, -15],
      [5, -10],
      [16, -10],
      [23, 0],
      [23, 9],
      [-21, 9],
      [-21, -15],
    ],
    [
      [7, -8],
      [14, -8],
      [19, 0],
      [7, 0],
      [7, -8],
    ],
  ],
  "cargo-bike": [
    [
      [-18, 8],
      [-6, -8],
      [8, 8],
      [-18, 8],
    ],
    [
      [-6, -8],
      [14, -8],
      [21, 8],
    ],
    [
      [12, -13],
      [19, -13],
    ],
    [
      [-9, -12],
      [-2, -12],
    ],
    [
      [-23, -17],
      [-10, -17],
      [-10, -4],
      [-23, -4],
      [-23, -17],
    ],
  ],
};

/** Drops the rounding error a turn leaves behind once it is over. */
function _getRounded(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** A point of the outline, drawn facing right, as the pose turns it. */
function _getPosedPoint({
  x,
  y,
  pose: { facing, tilt },
}: Readonly<{ x: number; y: number; pose: ConvoyPose }>) {
  const turned = x * facing;
  return {
    x: _getRounded(turned * Math.cos(tilt) - y * Math.sin(tilt)),
    y: _getRounded(turned * Math.sin(tilt) + y * Math.cos(tilt)),
  };
}

function _buildBodyPath({
  vehicle,
  pose,
}: Readonly<{ vehicle: Props["vehicle"]; pose: ConvoyPose }>) {
  return VEHICLE_OUTLINES[vehicle]
    .map((points) => {
      return points
        .map(([x, y], index) => {
          const point = _getPosedPoint({ x, y, pose });
          return `${index ? "L" : "M"}${point.x} ${point.y}`;
        })
        .join(" ");
    })
    .join(" ");
}

/** The delivery on its way, leaning with the road and never upside down. */
export function ConvoyVehicle({
  journey: { x, y, pose, phase },
  vehicle,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokes = useConvoyStrokes();
  const line = {
    profile: tokens.sketch.shape,
    stroke: accent,
    strokeWidth: strokes.figure,
  };
  return (
    <g
      data-vehicle={vehicle}
      data-phase={phase}
      transform={`translate(${x} ${y})`}
    >
      <SteadyShape
        {...line}
        shape={{ kind: "path", d: _buildBodyPath({ vehicle, pose }) }}
        fill={tokens.color.surface}
      />
      {[-14, 16].map((wheel) => {
        const center = _getPosedPoint({ x: wheel, y: 10, pose });
        return (
          <SteadyShape
            {...line}
            key={wheel}
            shape={{ kind: "circle", cx: center.x, cy: center.y, r: 6 }}
            fill={tokens.color.ground}
          />
        );
      })}
    </g>
  );
}
