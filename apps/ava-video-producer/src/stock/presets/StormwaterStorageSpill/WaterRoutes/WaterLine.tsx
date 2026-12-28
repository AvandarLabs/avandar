import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLinePart, type Point } from "./getLinePart";
import { makePathFromPoints } from "./makePathFromPoints";
import type { ReactNode } from "react";

type Props = {
  points: readonly Point[];
  progress: number;
  color: string;
  strokeWidth: number;
};

/** The length of the arrowhead, and how far it reaches to either side. */
const HEAD = { length: 10, reach: 6 };

/** Water on its way along a line. Before it sets out nothing is painted. */
export function WaterLine({
  points,
  progress,
  color,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  if (progress <= 0) {
    return null;
  }
  const { body, tip, direction, head } = getLinePart({
    points,
    progress,
    headLength: HEAD.length,
  });
  const neck = body[body.length - 1];
  const corners = [-HEAD.reach, HEAD.reach].map((reach) => {
    return {
      x: neck.x - head * reach * direction.y,
      y: neck.y + head * reach * direction.x,
    };
  });
  // At first the arrowhead is all there is of the last leg.
  const isBodyPainted =
    body.length > 2 || neck.x !== body[0].x || neck.y !== body[0].y;
  return (
    <>
      {isBodyPainted ? (
        <SteadyShape
          shape={{ kind: "path", d: makePathFromPoints(body) }}
          profile={sketch.shape}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      ) : undefined}
      {head > 0 ? (
        <path
          d={`${makePathFromPoints([corners[0], tip, corners[1]])} Z`}
          fill={color}
        />
      ) : undefined}
    </>
  );
}
