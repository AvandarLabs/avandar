import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MARK_TOP } from "../measurementLayout.constants";
import type { ReactNode } from "react";

type Props = {
  x: number;
  bottom: number;
  color: string;
  [data: `data-${string}`]: string;
};

/** The mark straight over the end of a length. */
export function EndMark({
  x,
  bottom,
  color,
  ...marks
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  return (
    <g {...marks}>
      <SteadyShape
        shape={{ kind: "path", d: `M${x} ${MARK_TOP} V${bottom}` }}
        profile={sketch.shape}
        stroke={color}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
