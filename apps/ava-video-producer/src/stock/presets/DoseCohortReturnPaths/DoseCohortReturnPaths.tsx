import { BaselineCount } from "./BaselineCount";
import { CohortLane } from "./CohortLane/CohortLane";
import { CohortLegend } from "./CohortLegend";
import { SceneLabel } from "./SceneLabel";
import { VisitHeader } from "./VisitHeader";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./DoseCohortReturnPaths.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
const SCENE_LABEL = { slotId: "sceneLabel", fieldPath: ["sceneLabel"] };
const BASELINE_LABEL = {
  slotId: "copy.baseline",
  fieldPath: ["copy", "baseline"],
};

/** Visit arches pass over a fixed set of identity lanes. */
export function DoseCohortReturnPaths({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <SceneLabel
        fit={SCENE_LABEL}
        text={input.sceneLabel}
        x={32}
        y={30}
        width={700}
      />
      <SceneLabel
        fit={BASELINE_LABEL}
        text={input.copy.baseline}
        x={32}
        y={60}
        width={360}
      />
      <BaselineCount count={input.participants.length} />
      {input.visits.map((visit, index) => {
        return (
          <VisitHeader
            key={visit.id}
            {...{ input, visit, index, frame, accent }}
          />
        );
      })}
      {input.participants.map((participant, index) => {
        return (
          <CohortLane
            key={participant.id}
            {...{ input, participant, index, frame, accent }}
          />
        );
      })}
      <CohortLegend input={input} />
    </g>
  );
}
