import { Motion } from "../../../motion";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  d: string;
  color: string;
  /** From 0 while tests still run to 1 for the result. */
  emphasis: number;
};

/** The line through the points that are known to stay. */
export function SimplifiedTrace({
  d,
  color,
  emphasis,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const from = useCappedStroke("default");
  const to = useCappedStroke("emphasis");
  return (
    <g data-simplified-trace="kept">
      <SteadyShape
        data-recursive-trace="retained"
        shape={{ kind: "path", d }}
        profile={sketch.shape}
        stroke={color}
        strokeWidth={Motion.mix({ t: emphasis, from, to })}
        strokeLinejoin="round"
      />
    </g>
  );
}
