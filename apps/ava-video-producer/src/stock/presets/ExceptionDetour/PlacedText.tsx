import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import type { PlacedLabel } from "./useDetourLayout";
import type { ReactNode } from "react";

type Props = {
  label: Readonly<PlacedLabel>;
  opacity?: number;
  color?: string;
};

/** One measured label at its place, fading in on its cue. */
export function PlacedText({
  label: { fitted, x, y },
  opacity = 1,
  color,
}: Readonly<Props>): ReactNode {
  return (
    <g opacity={opacity}>
      <PaintedFitText fitted={fitted} position={{ x, y }} color={color} />
    </g>
  );
}
