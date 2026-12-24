import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CohortCount } from "./CohortCount";
import { CohortDots } from "./CohortDots";
import { CohortHeading } from "./CohortHeading";
import { CohortLegend } from "./CohortLegend";
import { CohortTotal } from "./CohortTotal";
import { COHORT_CUE } from "./DotMatrix.constants";
import { getCohortGeometryFromInput } from "./getCohortGeometryFromInput";
import { useCohortFade } from "./useCohortFade";
import type { Props } from "./DotMatrix.types";
import type { ReactNode } from "react";

/**
 * A cohort as one dot for each example, of which the selected share fills in.
 * The neutral dots and their total come first, then every filled dot moves the
 * count by one, and the legend names the groups once the count is final.
 */
export function DotMatrix(props: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, stroke, alpha, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const opacity = useCohortFade({ frame: props.frame, cue: COHORT_CUE });
  const cohort = getCohortGeometryFromInput(props.input);
  const drawing = {
    ...props,
    atomic,
    color,
    stroke,
    alpha,
    sketch,
    shapes,
    motion,
    cohort,
  };
  return (
    <g>
      <g opacity={opacity}>
        <CohortHeading {...drawing} />
        <CohortDots {...drawing} />
        <CohortTotal {...drawing} />
      </g>
      <CohortCount {...drawing} />
      <CohortLegend {...drawing} />
    </g>
  );
}
