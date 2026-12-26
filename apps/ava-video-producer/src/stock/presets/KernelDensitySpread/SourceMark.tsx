import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  [data: `data-${string}`]: string | undefined;
};

const RADIUS = 4;

/** The dot of one observation, in the plot and beside their number. */
export function SourceMark({ x, y, ...data }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  return (
    <SteadyShape
      {...data}
      shape={{ kind: "circle", cx: x, cy: y, r: RADIUS }}
      profile={sketch.shape}
      fill={color.text}
      stroke={color.ground}
      strokeWidth={strokeWidth}
    />
  );
}
