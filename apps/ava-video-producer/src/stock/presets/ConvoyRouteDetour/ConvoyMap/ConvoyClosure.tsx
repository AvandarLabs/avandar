import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getStagePoint } from "../getConvoyPath";
import { useConvoyStrokes } from "../useConvoyStrokes";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ConvoyPoint } from "../getConvoyPath";
import type { ReactNode } from "react";

type Props = {
  kind: Input["obstruction"]["kind"];
  start: ConvoyPoint;
  end: ConvoyPoint;
};

/** The closure in the middle of its stretch, which never changes. */
export function ConvoyClosure({
  kind,
  start,
  end,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokes = useConvoyStrokes();
  const { x, y } = getStagePoint({
    x: (start.x + end.x) / 2,
    y: (start.y + end.y) / 2,
  });
  return (
    <g data-obstruction={kind} transform={`translate(${x} ${y})`}>
      <SteadyShape
        shape={{ kind: "path", d: "M-20 -17 L20 17 M-20 17 L20 -17" }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.highlight}
        strokeWidth={strokes.closure}
      />
      {kind === "bridge-closure" ? (
        <SteadyShape
          shape={{ kind: "path", d: "M-28 -24 V24 M28 -24 V24" }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.highlight}
          strokeWidth={strokes.gate}
        />
      ) : undefined}
    </g>
  );
}
