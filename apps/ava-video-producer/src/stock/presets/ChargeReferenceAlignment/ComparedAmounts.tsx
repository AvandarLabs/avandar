import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AmountLane } from "./AmountLane";
import { getBarWidth } from "./chargePlaceHelpers";
import { CHARGE_CUES } from "./getRowCue";
import { ZeroLine } from "./ZeroLine";
import type { Input } from "./ChargeReferenceAlignment.schema";
import type { ChargeComparison } from "./getComparisonFromInput";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  comparison: ChargeComparison;
};

/** Frames both bars take to grow, before the theme's tempo. */
const GROW_FRAMES = 28;

/** Two amounts of the same case, measured from one zero on one scale. */
export function ComparedAmounts({
  input,
  frame,
  accent,
  comparison: { billed, reference, domain },
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { accentAlt } = GraphicThemeHooks.useGraphicTokens().color;
  const { amounts, measured } = CHARGE_CUES;
  const grown = getCueProgress({
    frame,
    cue: amounts,
    frames: motion.scale(GROW_FRAMES),
    last: measured,
    easing: motion.travel.easing,
  });
  const lanes = [
    { source: "invoice", minor: billed, fill: accent },
    { source: "reference", minor: reference, fill: accentAlt },
  ] as const;
  return (
    <g>
      <ZeroLine accent={accent} />
      {lanes.map((lane, index) => {
        const barWidth = grown * getBarWidth({ total: lane.minor, domain });
        return (
          <AmountLane
            key={lane.source}
            {...{ ...lane, input, index, domain, barWidth }}
          />
        );
      })}
    </g>
  );
}
