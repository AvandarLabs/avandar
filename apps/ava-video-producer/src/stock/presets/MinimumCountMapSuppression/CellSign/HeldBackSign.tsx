import { SketchedShape } from "../../../primitives/SketchedShape";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getHatchPath } from "./getHatchPath";
import type { ReactNode } from "react";

type Props = {
  /** The middle of the sign. */
  x: number;
  y: number;
  color: string;
  strokeWidth: number;
};

const BOX = { width: 38, height: 16 };
const NUM_CROSSES = 3;

/** A small box, crossed out all over: a count that is held back. */
export function HeldBackSign({
  x,
  y,
  color,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const box = { ...BOX, x: x - BOX.width / 2, y: y - BOX.height / 2 };
  return (
    <g>
      <SteadyRect {...{ ...box, strokeWidth }} fill="none" stroke={color} />
      <SketchedShape
        shape={{
          kind: "path",
          d: getHatchPath({ ...box, numCrosses: NUM_CROSSES }),
        }}
        profile={{ ...sketch.shape, roughness: 0 }}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
