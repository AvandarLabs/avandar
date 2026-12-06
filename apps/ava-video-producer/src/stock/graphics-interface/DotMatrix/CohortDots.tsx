import { Text } from "../../graphics-common/Text";
import { FILL_AT, HEADING_SIZE } from "./DotMatrix.constants";
import type { Drawing } from "./DotMatrix.types";
import type { ReactNode } from "react";

type Props = Pick<
  Drawing,
  "input" | "cohort" | "motion" | "frame" | "color" | "atomic" | "accent"
>;

const HEADING_FIT = {
  slotId: "heading",
  fieldPath: ["heading"],
  width: 620,
  classicReference: { fontId: "arial", fontSize: 31, width: 620 },
} as const;

/** Renders the cohort dots layer for DotMatrix. */
export function CohortDots({
  input,
  cohort,
  motion,
  frame,
  color,
  atomic,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <Text role="title" x={64} y={118} size={HEADING_SIZE} fit={HEADING_FIT}>
        {input.heading}
      </Text>
      {cohort.dots.map((dot, index) => {
        const t = dot.selected
          ? motion.ramp(frame, FILL_AT + index, motion.chip)
          : 0;
        return (
          <g key={index}>
            <circle
              cx={dot.x}
              cy={dot.y}
              r={8}
              fill={color.inactive}
              fillOpacity={atomic.opacity["30"]}
            />
            {dot.selected ? (
              <circle cx={dot.x} cy={dot.y} r={8} fill={accent} opacity={t} />
            ) : null}
          </g>
        );
      })}
    </>
  );
}
