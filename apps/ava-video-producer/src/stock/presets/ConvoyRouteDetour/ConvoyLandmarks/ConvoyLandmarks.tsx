import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConvoyOrdinal } from "../ConvoyOrdinal";
import { getConvoyRouteFromRole } from "../getConvoyRouteFromRole";
import { ArrivalGate } from "./ArrivalGate";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

const LANDMARKS = ["depot", "destination", "junction"] as const;

/** Numbered depot, receiving gate and branch junction match the label rail. */
export function ConvoyLandmarks({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  // ConvoyRouteDetour.schema requires exactly one blocked route with at
  // least four points.
  const points = getConvoyRouteFromRole({ input, role: "blocked" }).points;
  const destination = points.at(-1)!;
  return (
    <g>
      {[points[0], destination, points[1]].map((point, index) => {
        return (
          <ConvoyOrdinal
            key={LANDMARKS[index]}
            slotId={`landmarks.${index}`}
            fieldPath={["routes"]}
            x={80 + point.x * 800}
            y={180 + point.y * 280 + 44}
            ordinal={index + 1}
            anchor="middle"
          />
        );
      })}
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${80 + points[0].x * 800 - 20} ${180 + points[0].y * 280 - 22} v-20 l20 -15 l20 15 v20 Z`,
        }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={tokens.color.accentAlt}
      />
      <ArrivalGate destination={destination} frame={frame} accent={accent} />
    </g>
  );
}
