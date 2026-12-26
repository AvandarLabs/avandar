import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STOP } from "./networkPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  isReached: boolean;
  isStart: boolean;
  accent: string;
  /** Wider than usual where it goes around another stop on its place. */
  radius?: number;
};

/**
 * The sign of a stop: hollow, and full once it is reached. The start has a
 * second ring. It is the same on the map and in the list.
 */
export function StopSign({
  x,
  y,
  isReached,
  isStart,
  accent,
  radius = STOP.radius,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const isAround = radius > STOP.radius;
  const fill = isReached ? accent : color.ground;
  const strokeWidth = Math.min(useCappedStroke("default"), STOP.line);
  const line = {
    profile: sketch.shape,
    stroke: isReached ? accent : quiet,
    strokeWidth,
  };
  return (
    <>
      <SteadyShape
        {...line}
        shape={{ kind: "circle", cx: x, cy: y, r: radius }}
        fill={isAround ? "none" : fill}
      />
      {isStart ? (
        <SteadyShape
          {...line}
          shape={{ kind: "circle", cx: x, cy: y, r: radius + STOP.ringStep }}
        />
      ) : undefined}
    </>
  );
}
