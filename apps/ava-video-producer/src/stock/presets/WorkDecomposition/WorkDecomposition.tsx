import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getWorkDecompositionTextSlots } from "./getWorkDecompositionTextSlots/getWorkDecompositionTextSlots";
import { getWorkPartitionFromInput } from "./getWorkPartitionFromInput";
import { OriginalWorkSlab } from "./OriginalWorkSlab";
import { WorkCutLinesAndParentLabel } from "./WorkCutLinesAndParentLabel";
import { WorkGroupingLabel } from "./WorkGroupingLabel";
import { WorkSlabBrackets } from "./WorkSlabBrackets";
import { WorkUnitAndEffortLabels } from "./WorkUnitAndEffortLabels";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./WorkDecomposition.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & {
  input: Input;
};

/**
 * A conserved slab becomes proportionally weighted, externally labeled pieces.
 */
export function WorkDecomposition({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getWorkDecompositionTextSlots({ input, theme });
  const separation = motion.ramp(frame, 86, motion.scale(38));
  const pieces = getWorkPartitionFromInput(input);
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g opacity={motion.ramp(frame, 12, motion.scale(26))}>
        <OriginalWorkSlab
          frame={frame}
          accent={accent}
          tokens={tokens}
          scales={scales}
          motion={motion}
        />
        <WorkSlabBrackets
          frame={frame}
          input={input}
          accent={accent}
          tokens={tokens}
          motion={motion}
          pieces={pieces}
        />
        <WorkCutLinesAndParentLabel
          frame={frame}
          input={input}
          accent={accent}
          separation={separation}
          pieces={pieces}
        />
        <g opacity={separation}>
          <WorkGroupingLabel accent={accent} />
          <WorkUnitAndEffortLabels input={input} accent={accent} />
        </g>
      </g>
    </StockTextSlotsContext.Provider>
  );
}
