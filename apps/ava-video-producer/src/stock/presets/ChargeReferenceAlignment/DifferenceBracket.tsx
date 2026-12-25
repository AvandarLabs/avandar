import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BRACKET, getBarWidth, getLaneTop, LANES } from "./chargePlaces";
import type { Input } from "./ChargeReferenceAlignment.schema";
import type { ChargeComparison } from "./getComparisonFromInput";
import type { ReactNode } from "react";

type Props = { comparison: ChargeComparison; focus: Input["focus"] };

/**
 * Where the arm of a bar starts. It runs down from the bar itself, unless the
 * other bar and its words are in the way.
 */
function _getArmTop({
  index,
  isLonger,
  focus,
}: Readonly<{
  index: number;
  isLonger: boolean;
  focus: Input["focus"];
}>): number {
  const lane = isLonger ? index : 1;
  return getLaneTop(lane) + LANES.heights[focus] + BRACKET.clearance;
}

/** What one amount has over the other, from the end of one bar to the other. */
export function DifferenceBracket({
  comparison: { billed, reference, domain },
  focus,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const [first, second] = [
    { total: billed, isLonger: billed > reference },
    { total: reference, isLonger: reference > billed },
  ].map(({ total, isLonger }, index) => {
    return {
      x: LANES.zeroX + getBarWidth({ total, domain }),
      top: _getArmTop({ index, isLonger, focus }),
    };
  });
  return (
    <g data-difference-bracket="">
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${first.x} ${first.top} V${BRACKET.y} H${second.x} V${second.top}`,
        }}
        profile={sketch.shape}
        fill="none"
        stroke={color.highlight}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
