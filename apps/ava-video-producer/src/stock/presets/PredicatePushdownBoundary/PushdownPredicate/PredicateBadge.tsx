import { useCopyFill } from "../../../primitives/RoomyLabel/useCopyFill";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { getConditionText } from "../getConditionText";
import { PushdownLabel } from "../PushdownLabel";
import { PUSHDOWN_BADGE } from "../pushdownPlaces.constants";
import { type PushdownLayout } from "../usePushdownLayout";
import { usePushdownStyle } from "../usePushdownStyle";
import type { Input } from "../PredicatePushdownBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  accent: string;
  left: number;
  badge: PushdownLayout["badge"];
};

/** The condition as one badge: comparison, threshold and unit. */
export function PredicateBadge({
  input,
  accent,
  left,
  badge: { height, ...band },
}: Readonly<Props>): ReactNode {
  const { rx, strokeWidth } = usePushdownStyle().badge;
  const { top, width, inset } = PUSHDOWN_BADGE;
  const box = { left, top, width, height, radius: rx, stroke: strokeWidth / 2 };
  return (
    <g data-predicate="true" data-unit={input.metric.unit} data-x={left}>
      <SteadyRect
        {...{ x: left, y: top, width, height, rx, strokeWidth }}
        fill={useCopyFill()}
        stroke={accent}
      />
      <PushdownLabel
        {...band}
        text={getConditionText(input)}
        x={left + inset}
        width={width - 2 * inset}
        step="md"
        card="copy"
        fit={{
          slotId: "predicate.comparison",
          fieldPath: ["metric", "unit"],
          container: box,
        }}
      />
    </g>
  );
}
