import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** The middle of the sign. */
  x: number;
  y: number;
  color: string;
  /** How heavy the dash is. */
  strokeWidth: number;
};

const LENGTH = 26;

/** A dash: there is no data, which is not a count of nothing. */
export function MissingSign({
  x,
  y,
  color,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <SteadyShape
      shape={{
        kind: "line",
        x1: x - LENGTH / 2,
        y1: y,
        x2: x + LENGTH / 2,
        y2: y,
      }}
      profile={sketch.shape}
      stroke={color}
      strokeWidth={strokeWidth}
    />
  );
}
