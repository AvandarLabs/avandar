import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CleanupLaneHeading } from "./CleanupLaneHeading";
import { EXPLANATION_CUE, RAIL_CUE, TITLE_CUE } from "./getCleanupEditSpan";
import type { Input } from "./CellNormalization.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
};
/**
 * The right lane holds originals in a rail and edit explanations in ghost
 * mode.
 */
export function CleanupComparisonHeading({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const inline = input.comparison === "inline-ghost";
  if (
    inline
      ? !input.showEditLabels ||
        frame < EXPLANATION_CUE ||
        !input.rows.some((row) => {
          return row.before !== row.after;
        })
      : frame < RAIL_CUE
  ) {
    return undefined;
  }
  return (
    <CleanupLaneHeading
      text={inline ? input.columnLabels.change : input.columnLabels.original}
      labelRole={inline ? "change" : "original"}
      placement={inline ? "edit" : "retained"}
      x={514}
      y={122}
      opacity={
        inline
          ? 1
          : getSteadyProgress({
              frame,
              from: RAIL_CUE - 1,
              to: TITLE_CUE - 1,
              easing: motion.reveal.easing,
            })
      }
    />
  );
}
