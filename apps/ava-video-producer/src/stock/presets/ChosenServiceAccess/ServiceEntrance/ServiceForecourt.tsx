import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { y: number };

/** From one side of the stage to the other. */
const SPAN = { left: 25, right: 935 };

/** The ground that every way up starts from, and that people stand on. */
export function ServiceForecourt({ y }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  return (
    <SteadyShape
      data-forecourt
      shape={{ kind: "path", d: `M${SPAN.left} ${y} H${SPAN.right}` }}
      profile={sketch.shape}
      stroke={color.line}
      strokeWidth={strokeWidth}
    />
  );
}
