import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./ExpiringLease.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  elapsed: number;
  x: number;
  y: number;
  accent: string;
};
/** A finite collar drops one authored segment at each evenly spaced beat. */
export function LeaseCollar({
  input,
  elapsed,
  x,
  y,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      {Array.from({ length: input.lifetime.value }, (_, segment) => {
        const angle =
          (segment * Math.PI * 2) / input.lifetime.value - Math.PI / 2;
        const end = angle + ((Math.PI * 2) / input.lifetime.value) * 0.72;
        const d = `M${x + Math.cos(angle) * 46} ${y + Math.sin(angle) * 46} A46 46 0 ${end - angle > Math.PI ? 1 : 0} 1 ${x + Math.cos(end) * 46} ${y + Math.sin(end) * 46}`;
        return (
          <g
            key={segment}
            data-lifetime-segment={segment}
            data-active={segment >= elapsed}
          >
            {segment >= elapsed ? (
              <SteadyShape
                shape={{ kind: "path", d }}
                profile={tokens.sketch.shape}
                fill="none"
                stroke={accent}
                strokeWidth={Math.min(8, scales.stroke(tokens.stroke.emphasis))}
                strokeLinecap="round"
              />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
