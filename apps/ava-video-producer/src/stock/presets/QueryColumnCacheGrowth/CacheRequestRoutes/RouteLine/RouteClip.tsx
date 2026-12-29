import { getDrawnRouteBoxes } from "../getDrawnRouteBoxes";
import { START_Y, TURN_Y } from "./routeLine.constants";
import type { ReactNode } from "react";

/** Room beside the stroke of a hand-drawn line, which strays a little less. */
const STRAY = 2;

type Props = {
  /** Names the clip, unique to this route. */
  id: string;
  startX: number;
  endX: number;
  endY: number;
  /** How much of the line is drawn, from 0 to 1. */
  progress: number;
  strokeWidth: number;
};

/** Everything a hand-drawn line may paint on, as far as it has come. */
export function RouteClip({
  id,
  startX,
  endX,
  endY,
  progress,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const boxes = getDrawnRouteBoxes({
    points: [
      { x: startX, y: START_Y },
      { x: startX, y: TURN_Y },
      { x: endX, y: TURN_Y },
      { x: endX, y: endY },
    ],
    progress,
    margin: strokeWidth / 2 + STRAY,
  });
  return (
    <clipPath id={id}>
      {boxes.map((box, index) => {
        return <rect key={index} {...box} />;
      })}
    </clipPath>
  );
}
