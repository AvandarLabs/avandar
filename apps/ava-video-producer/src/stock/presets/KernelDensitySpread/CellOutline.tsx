import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  size: number;
  [data: `data-${string}`]: number | undefined;
};

/**
 * The outline of the marked cell, in the plot and beside its values. A seam in
 * the color of the ground keeps it visible on every color of the field.
 */
export function CellOutline({
  x,
  y,
  size,
  ...data
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const box = { x, y, width: size, height: size, fill: "none" };
  return (
    <>
      <SteadyRect
        {...box}
        stroke={color.ground}
        strokeWidth={strokeWidth * 2}
      />
      <SteadyRect
        {...data}
        {...box}
        stroke={color.text}
        strokeWidth={strokeWidth}
      />
    </>
  );
}
