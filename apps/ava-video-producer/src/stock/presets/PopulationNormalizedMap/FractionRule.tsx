import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** The fraction it belongs to. */
  id: string;
  x1: number;
  x2: number;
  y: number;
};

/** The line between a count and the people it is divided by. */
export function FractionRule({ id, x1, x2, y }: Readonly<Props>): ReactNode {
  const { sketch, color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-fraction-rule={id}>
      <SteadyShape
        shape={{ kind: "line", x1, y1: y, x2, y2: y }}
        profile={sketch.shape}
        stroke={color.textMuted}
        strokeWidth={useCappedStroke("hairline")}
      />
    </g>
  );
}
