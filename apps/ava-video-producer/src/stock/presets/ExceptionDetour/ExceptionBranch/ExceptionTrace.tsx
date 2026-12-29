import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPathData, type DetourPath } from "../detourPathHelpers";
import type { ReactNode } from "react";

type Props = {
  /** The part of the branch behind the case, from the junction on. */
  travelled: DetourPath;
  lineWidth: number;
};

/** The line the case leaves behind on its way to the exception's card. */
export function ExceptionTrace({
  travelled,
  lineWidth,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-exception-route="true">
      <SteadyShape
        shape={{ kind: "path", d: getPathData(travelled) }}
        profile={sketch.shape}
        stroke={color.highlight}
        strokeWidth={lineWidth}
      />
    </g>
  );
}
