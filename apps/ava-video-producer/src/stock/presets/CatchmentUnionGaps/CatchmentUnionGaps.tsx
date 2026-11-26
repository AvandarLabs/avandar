import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CatchmentGeometry } from "./CatchmentGeometry";
import { CatchmentRoster } from "./CatchmentRoster";
import { CatchmentSummary } from "./CatchmentSummary";
import { getCatchmentUnionTextSlots } from "./getCatchmentUnionTextSlots/getCatchmentUnionTextSlots";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./CatchmentUnionGaps.schema";
import type { ReactNode } from "react";
/** Inputs for CatchmentUnionGaps. */
type Props = GraphicProps & { input: Input };
/**
 * Separate catchments fuse around stationary, individually keyed households.
 */
export function CatchmentUnionGaps({
  frame,
  accent,
  id,
  input,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getCatchmentUnionTextSlots({ input, theme });
  const progress = motion.ramp(
    frame,
    36,
    motion.scale(72),
    motion.travel.easing,
  );
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <CatchmentGeometry
          input={input}
          progress={progress}
          accent={accent}
          id={id}
          slots={slots}
        />
        <CatchmentRoster
          input={input}
          progress={progress}
          accent={accent}
          slots={slots}
        />
        <CatchmentSummary input={input} accent={accent} slots={slots} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
