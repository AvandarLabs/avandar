import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./ProtectedWorkBoundary.schema";
import type { ReactNode } from "react";

type Props = { id: string; pattern: Input["protectedPattern"] };

/** The side of the repeated tile, and the heaviest line that leaves gaps. */
const TILE = 8;
const HEAVIEST = 2.5;

/** The hatching or the dots of time that is not for work. */
export function ProtectedBoundaryPattern({
  id,
  pattern,
}: Readonly<Props>): ReactNode {
  const { color: colors, sketch } = GraphicThemeHooks.useGraphicTokens();
  const color = useQuietLineColor({ accent: colors.accent, on: "surface" });
  const strokeWidth = Math.min(useCappedStroke("hairline"), HEAVIEST);
  return (
    <defs>
      <pattern id={id} width={TILE} height={TILE} patternUnits="userSpaceOnUse">
        {pattern === "hatch" ? (
          <SteadyShape
            shape={{ kind: "path", d: "M0 8 L8 0" }}
            profile={sketch.shape}
            stroke={color}
            strokeWidth={strokeWidth}
          />
        ) : (
          <circle cx={3} cy={3} r={1.2} fill={color} />
        )}
      </pattern>
    </defs>
  );
}
