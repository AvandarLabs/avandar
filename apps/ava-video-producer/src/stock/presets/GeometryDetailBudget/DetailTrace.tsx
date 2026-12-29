import { DETAIL_CUES } from "./detailCues.constants";
import { makeDetailPathFromIndices } from "./makeDetailPathFromIndices";
import { OriginalTrace } from "./OriginalTrace";
import { SimplifiedTrace } from "./SimplifiedTrace";
import { useCueProgress } from "./useCueProgress";
import type { Input } from "./GeometryDetailBudget.schema";
import type { DetailState } from "./getDetailStateFromInput";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  state: DetailState;
};

/**
 * The original line, and over it the simplified one as far as the verdicts
 * have made it. Both go through the same points.
 */
export function DetailTrace({
  input: { vertices },
  frame,
  accent,
  state: { numVerdicts, keptIndices },
}: Readonly<Props>): ReactNode {
  const paled = useCueProgress({
    frame,
    cue: DETAIL_CUES.result,
    last: DETAIL_CUES.settled,
    step: "reveal",
  });
  return (
    <g>
      <OriginalTrace {...{ vertices, frame, accent, paled }} />
      {numVerdicts > 0 ? (
        <SimplifiedTrace
          d={makeDetailPathFromIndices({ vertices, indices: keptIndices })}
          color={accent}
          emphasis={paled}
        />
      ) : undefined}
    </g>
  );
}
