import { CohortLegendEntry } from "./CohortLegendEntry";
import { LEGEND_CUE } from "./DotMatrix.constants";
import { useCohortFade } from "./useCohortFade";
import type { Drawing } from "./DotMatrix.types";
import type { ReactNode } from "react";

type Props = Pick<Drawing, "accent" | "atomic" | "color" | "frame" | "input">;

/**
 * Every group with its size, in the order of the input. It stays bare until the
 * count is final, and its place is measured all along.
 */
export function CohortLegend(props: Readonly<Props>): ReactNode {
  const opacity = useCohortFade({ frame: props.frame, cue: LEGEND_CUE });
  return (
    <g opacity={opacity} data-cohort-legend="true">
      {props.input.groups.map((group, index) => {
        const x = 78 + index * 189;
        return (
          <CohortLegendEntry
            key={x}
            {...{ group, index, x }}
            isVisible={props.input.showLegend}
            accent={props.accent}
            inactive={props.color.inactive}
            dimmed={props.atomic.opacity["30"]}
          />
        );
      })}
    </g>
  );
}
