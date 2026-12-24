import { Text } from "../../graphics-common/Text";
import { COUNT_SIZE, FILL_CUE } from "./DotMatrix.constants";
import { isDotFilled } from "./getCohortGeometryFromInput";
import { useCohortCountFit } from "./useCohortCountFit";
import type { Drawing } from "./DotMatrix.types";
import type { ReactNode } from "react";

/**
 * The number of filled dots, from the frame the first one fills on. Its place
 * is measured before that, for every number it will show.
 */
export function CohortCount({
  accent,
  cohort,
  frame,
}: Readonly<Pick<Drawing, "accent" | "cohort" | "frame">>): ReactNode {
  const selected = cohort.dots.filter((dot) => {
    return isDotFilled({ dot, frame });
  }).length;
  const countFit = useCohortCountFit(selected, cohort.selectedTotal);
  return countFit && frame >= FILL_CUE ? (
    <Text
      role="figure"
      x={744}
      y={288}
      size={COUNT_SIZE}
      fill={accent}
      fit={countFit}
    >
      {selected}
    </Text>
  ) : null;
}
