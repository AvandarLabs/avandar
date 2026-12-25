import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { accent: string };

/** The way out and the way back, in the gap between both sides. */
const ROUTES = { out: "M574 180 H614", back: "M614 154 H574" };

/** The way over the border for the question, and the one for the plan. */
export function ExecutionRoutes({ accent }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const line = { profile: sketch.shape, strokeWidth };
  return (
    <>
      <g data-outbound-route="true">
        <SteadyShape
          shape={{ kind: "path", d: ROUTES.out }}
          {...line}
          stroke={color.highlight}
        />
      </g>
      <g data-inbound-route="true">
        <SteadyShape
          shape={{ kind: "path", d: ROUTES.back }}
          {...line}
          stroke={accent}
        />
      </g>
    </>
  );
}
