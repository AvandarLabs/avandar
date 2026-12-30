import { SteadyShape } from "../../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RouteClip } from "./RouteClip";
import { START_Y, TURN_Y } from "./routeLine.constants";
import type { ReactNode } from "react";

type Props = {
  /** Names the clip of a hand-drawn line, unique to this route. */
  id: string;
  startX: number;
  endX: number;
  endY: number;
  /** How much of the line is drawn, from 0 to 1. */
  progress: number;
  color: string;
  strokeWidth: number;
};

/**
 * A smooth route draws on as one dash over a path normalised to this length,
 * so it is geometry, not a theme dash.
 */
const DRAW_ON_LENGTH = 1;

/** The line of one route, drawn from its request toward its column. */
export function RouteLine({ color, ...route }: Readonly<Props>): ReactNode {
  const { id, startX, endX, endY, progress, strokeWidth } = route;
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  const d = `M${startX} ${START_Y} V${TURN_Y} H${endX} V${endY}`;
  const line = {
    shape: { kind: "path", d },
    profile,
    fill: "none",
    stroke: color,
    strokeWidth,
  } as const;
  if (profile.roughness === 0) {
    return (
      <SteadyShape
        {...line}
        pathLength={DRAW_ON_LENGTH}
        strokeDasharray={DRAW_ON_LENGTH}
        strokeDashoffset={DRAW_ON_LENGTH * (1 - progress)}
      />
    );
  }
  return (
    <>
      <RouteClip {...route} />
      <g clipPath={`url(#${id})`}>
        <SteadyShape {...line} />
      </g>
    </>
  );
}
