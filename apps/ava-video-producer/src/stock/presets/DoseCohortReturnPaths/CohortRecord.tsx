import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CELL, getColumnX } from "./cohortLayoutHelpers";
import { VisitArch } from "./VisitArch";
import { VisitMark } from "./VisitMark";
import type { RowCues } from "./getCohortSchedule";
import type { VisitState } from "./visitStateHelpers";
import type { ReactNode } from "react";

type Props = {
  participantId: string;
  visitId: string;
  visitIndex: number;
  state: VisitState;
  y: number;
  frame: number;
  cues: RowCues;
  /** The color of its mark. */
  color: string;
};

const ARCH_FRAMES = 6;

/**
 * One person at one visit. An arch opens when they set out for it, and the
 * outcome is stamped when they arrive, or when they would have.
 */
export function CohortRecord({
  participantId,
  visitId,
  visitIndex,
  state,
  y,
  frame,
  cues: { departure, arrival },
  color,
}: Readonly<Props>): ReactNode {
  const { easing } = GraphicThemeHooks.useGraphicMotion().reveal;
  const x = getColumnX(visitIndex);
  if (frame <= departure) {
    return undefined;
  }
  return (
    <g
      data-record-person={participantId}
      data-record-visit={visitId}
      data-state={state}
    >
      {state === "recorded" ? (
        <g
          opacity={getSteadyProgress({
            frame,
            from: departure,
            to: departure + ARCH_FRAMES,
            easing,
          })}
        >
          <VisitArch {...{ participantId, visitId, x, y }} />
        </g>
      ) : undefined}
      {frame >= arrival ? (
        <VisitMark
          {...{ state, color }}
          x={x + CELL.markX}
          y={y + CELL.markY}
        />
      ) : undefined}
    </g>
  );
}
