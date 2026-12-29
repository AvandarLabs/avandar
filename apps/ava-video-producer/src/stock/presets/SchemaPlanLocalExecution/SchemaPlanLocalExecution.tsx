import { ExecutionBoundaries } from "./ExecutionBoundaries";
import { ExecutionCaptions } from "./ExecutionCaptions";
import { LocalQueryResult } from "./LocalQueryResult";
import { LocalRows } from "./LocalRows/LocalRows";
import { PLAN_CUES } from "./planCues.constants";
import { PlannerExchange } from "./PlannerExchange/PlannerExchange";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SchemaPlanLocalExecution.schema";
import type { ReactNode } from "react";

/** Inputs for SchemaPlanLocalExecution. */
type Props = GraphicProps & { input: Input };

/**
 * A device sends a question to a planner, gets a plan back, and applies it to
 * its own rows, which never leave it.
 */
export function SchemaPlanLocalExecution({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { boundaryLabels, copy, request, rows } = input;
  return (
    <g>
      <ExecutionBoundaries accent={accent} />
      <ExecutionCaptions {...{ boundaryLabels, copy, frame }} />
      <LocalRows {...{ input, frame, accent }} />
      <PlannerExchange {...{ input, frame, accent }} />
      {frame >= PLAN_CUES.result ? (
        <LocalQueryResult {...{ boundaryLabels, request, rows }} />
      ) : undefined}
    </g>
  );
}
