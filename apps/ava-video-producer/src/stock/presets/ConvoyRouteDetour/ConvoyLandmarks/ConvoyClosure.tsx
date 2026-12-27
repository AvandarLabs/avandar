import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useConvoyStrokes } from "../useConvoyStrokes";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ClosurePlace } from "./closurePlaceHelpers";
import type { ReactNode } from "react";

type Props = ClosurePlace & { kind: Input["obstruction"]["kind"] };

/** The closure on its stretch, which never changes. */
export function ConvoyClosure({
  kind,
  x,
  y,
  size,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokes = useConvoyStrokes();
  const scale = size === 1 ? "" : ` scale(${size})`;
  return (
    <g data-obstruction={kind} transform={`translate(${x} ${y})${scale}`}>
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
