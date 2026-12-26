import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PAGE } from "./releaseLayout.constants";
import { DECISION_CUE } from "./releaseScheduleHelpers";
import type { ReactNode } from "react";

/** From the page to the bracket's ends, and from there to its back. */
const REACH = 15;
/** How far it stands over the page at the top and at the bottom. */
const OVERHANG = 4;

/** What stands in the way of a page that has to stay. */
export function HeldBracket({ frame }: Readonly<{ frame: number }>): ReactNode {
  const { sketch, color } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const top = PAGE.y - OVERHANG;
  const height = PAGE.height + 2 * OVERHANG;
  return (
    <CueFadeIn frame={frame} {...DECISION_CUE}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${PAGE.x + PAGE.width + REACH} ${top} h${REACH} v${height} h-${REACH}`,
        }}
        profile={sketch.shape}
        data-held-bracket="true"
        stroke={color.highlight}
        strokeWidth={strokeWidth}
        fill="none"
      />
    </CueFadeIn>
  );
}
