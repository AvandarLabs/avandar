import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Edges } from "./clusterScene/getBracketBox";
import type { ReactNode } from "react";

type Props = {
  edges: Edges;
  /** How far its ends reach over what it holds. */
  reach: number;
  accent: string;
};

/** Two square brackets. Nothing else in the graphic has this form. */
export function BracketShape({
  edges: { left, right, top, bottom },
  reach,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const width = useCappedStroke("default");
  const [from, to] = [left + reach, right - reach];
  return (
    <SteadyShape
      shape={{
        kind: "path",
        d: `M${from} ${top} H${left} V${bottom} H${from} M${to} ${top} H${right} V${bottom} H${to}`,
      }}
      profile={sketch.shape}
      stroke={accent}
      strokeWidth={width}
    />
  );
}
