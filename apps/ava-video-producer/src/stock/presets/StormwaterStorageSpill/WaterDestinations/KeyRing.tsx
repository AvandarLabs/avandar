import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  /** From the middle to the middle of the line. */
  radius: number;
  strokeWidth: number;
  color: string;
};

/** The outline of a key whose destination got no water. */
export function KeyRing({
  x,
  y,
  radius,
  strokeWidth,
  color,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <SteadyShape
      shape={{ kind: "circle", cx: x, cy: y, r: radius }}
      profile={sketch.shape}
      stroke={color}
      strokeWidth={strokeWidth}
    />
  );
}
