import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONVOY_VEHICLE, getPosedPoint } from "./getPosedPoint";
import { useConvoyStrokes } from "./useConvoyStrokes";
import type { ConvoyPose } from "./convoyPathHelpers";
import type { ConvoyJourney } from "./getConvoyJourneyFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  journey: Pick<ConvoyJourney, "x" | "y" | "pose" | "phase">;
  vehicle: "truck" | "cargo-bike";
  accent: string;
};

function _buildBodyPath({
  vehicle,
  pose,
}: Readonly<{ vehicle: Props["vehicle"]; pose: ConvoyPose }>) {
  return CONVOY_VEHICLE.outlines[vehicle]
    .map((points) => {
      return points
        .map(([x, y], index) => {
          const point = getPosedPoint({ x, y, pose });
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
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const { wheels, axleY, wheelRadius } = CONVOY_VEHICLE;
  const strokes = useConvoyStrokes();
  const line = {
    profile: sketch.shape,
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
        fill={color.surface}
      />
      {wheels.map((wheel) => {
        const center = getPosedPoint({ x: wheel, y: axleY, pose });
        return (
          <SteadyShape
            {...line}
            key={wheel}
            shape={{
              kind: "circle",
              cx: center.x,
              cy: center.y,
              r: wheelRadius,
            }}
            fill={color.ground}
          />
        );
      })}
    </g>
  );
}
