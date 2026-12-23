import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HILL } from "./sedimentScene/sedimentScene.constants";
import type { ReactNode } from "react";

const { crest, toe, right, base } = HILL;

/** The common slope and outlet remain fixed through the intervention. */
export function SlopeGround(): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <g data-ground="hill">
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${crest.x} ${crest.y}L${toe.x} ${toe.y}H${right}V${base}H${crest.x}Z`,
          }}
          profile={tokens.sketch.shape}
          fill={tokens.color.surface}
          stroke={tokens.color.line}
          strokeWidth={scales.stroke(tokens.stroke.default)}
        />
      </g>
      <g data-exit="boundary">
        <SteadyShape
          shape={{ kind: "path", d: `M${toe.x} 280V420` }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.inactive}
          strokeWidth={scales.stroke(tokens.stroke.hairline)}
          strokeDasharray={atomic.dash.wide.join(" ")}
        />
      </g>
    </>
  );
}
