import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConvoyOrdinal } from "../ConvoyOrdinal";
import { getStagePoint } from "../getConvoyPath";
import { useConvoyStrokes } from "../useConvoyStrokes";
import { ArrivalGate } from "./ArrivalGate";
import type { ConvoyPoint } from "../getConvoyPath";
import type { ReactNode } from "react";

type Props = {
  /** The original road, which passes all three places. */
  points: readonly ConvoyPoint[];
  gate: number;
  accent: string;
};

const LANDMARKS = ["depot", "junction", "destination"] as const;

/** The three places, numbered in the order of the journey like the legend. */
export function ConvoyLandmarks({
  points,
  gate,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokes = useConvoyStrokes();
  const places = [points[0], points[1], points[points.length - 1]].map(
    getStagePoint,
  );
  const [depot, , destination] = places;
  return (
    <g>
      {places.map(({ x, y }, index) => {
        return (
          <ConvoyOrdinal
            key={LANDMARKS[index]}
            slotId={`landmarks.${index}`}
            fieldPath={["routes"]}
            x={x}
            y={y + 44}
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
      <ArrivalGate {...destination} opening={gate} accent={accent} />
    </g>
  );
}
