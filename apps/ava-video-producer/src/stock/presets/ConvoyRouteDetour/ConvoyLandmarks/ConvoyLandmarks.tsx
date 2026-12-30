import { useMemo } from "react";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConvoyOrdinal } from "../ConvoyOrdinal";
import { getStagePoint } from "../convoyPathHelpers";
import { getConvoyRouteFromRole } from "../getConvoyRouteFromRole";
import { useConvoyStrokes } from "../useConvoyStrokes";
import { useOrdinalSize } from "../useOrdinalSize";
import { ArrivalGate } from "./ArrivalGate";
import { ConvoyClosure } from "./ConvoyClosure";
import { getLandmarkPlaces } from "./getLandmarkPlaces";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  gate: number;
  accent: string;
};

const LANDMARKS = ["depot", "junction", "destination"] as const;

/**
 * The closure and the three places, numbered in the order of the journey like
 * the legend.
 */
export function ConvoyLandmarks({
  input,
  gate: opening,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokes = useConvoyStrokes();
  const fontSize = useOrdinalSize();
  // Seeking through the graphic never moves a landmark, so they are placed
  // once for all frames.
  const { closure, ordinals, gate, keeper } = useMemo(() => {
    return getLandmarkPlaces({ input, fontSize });
  }, [input, fontSize]);
  const { points } = getConvoyRouteFromRole({ input, role: "blocked" });
  const depot = getStagePoint(points[0]);
  return (
    <>
      <ConvoyClosure kind={input.obstruction.kind} {...closure} />
      <g>
        {ordinals.map(({ x, y }, index) => {
          return (
            <ConvoyOrdinal
              key={LANDMARKS[index]}
              slotId={`landmarks.${index}`}
              fieldPath={["routes"]}
              {...{ x, y }}
              ordinal={index + 1}
              anchor="middle"
            />
          );
        })}
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${depot.x - 20} ${depot.y - 22} v-20 l20 -15 l20 15 v20 Z`,
          }}
          profile={tokens.sketch.shape}
          fill={tokens.color.surface}
          stroke={tokens.color.accentAlt}
          strokeWidth={strokes.house}
        />
        <ArrivalGate {...{ ...gate, accent, keeper, opening }} />
      </g>
    </>
  );
}
