import { Motion } from "../../../../motion";
import { PushdownRow } from "../PushdownRow";
import type { usePushdownRowsPresentation } from "./usePushdownRowsPresentation";
import type { ReactNode } from "react";

const TRAVEL_CUE = 96;
const COPY_FADE_FRAMES = 4;
type Props = Pick<
  ReturnType<typeof usePushdownRowsPresentation>,
  "travel" | "settle" | "input" | "motion" | "frame" | "accent"
> & {
  row: ReturnType<typeof usePushdownRowsPresentation>["matches"][number];
  index: number;
};
/** Render one matching pushdown row. */
export function MatchingPushdownRow({
  row,
  index,
  travel,
  settle,
  input,
  motion,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <PushdownRow
      key={row.id}
      slotPrefix={`transferRows.${index}`}
      row={row}
      x={Motion.mix({ t: travel, from: 64, to: 580 })}
      y={Motion.mix({
        t: settle,
        from: 246 + input.rows.indexOf(row) * 32,
        to: 246 + index * 32,
      })}
      source={false}
      opacity={motion.ramp(frame, TRAVEL_CUE, motion.scale(COPY_FADE_FRAMES))}
      accent={accent}
    />
  );
}
