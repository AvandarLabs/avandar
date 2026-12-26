import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OPEN_CUE } from "../reviewCues.constants";
import { getCardBox } from "../reviewLayout.constants";
import type { ReactNode } from "react";

/** From the cards to the ends of the bracket, and from there to its back. */
const REACH = { ends: 8, back: 10 };

/** Holds both names together as long as nobody has chosen one. */
export function OpenBracket({
  frame,
  accent,
}: Readonly<{ frame: number; accent: string }>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const [first, second] = [getCardBox(0), getCardBox(1)];
  const x = first.x + first.width + REACH.ends;
  const [top, bottom] = [first.y + 8, second.y + second.height - 8];
  return (
    <CueFadeIn frame={frame} {...OPEN_CUE} data-unresolved-bracket="true">
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${x} ${top} h${REACH.back} V${bottom} h${-REACH.back}`,
        }}
        profile={sketch.shape}
        fill="none"
        stroke={accent}
        strokeWidth={strokeWidth}
      />
    </CueFadeIn>
  );
}
