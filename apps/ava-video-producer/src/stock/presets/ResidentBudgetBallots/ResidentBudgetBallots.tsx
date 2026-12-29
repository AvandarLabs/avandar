import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BallotClips } from "./BallotClips";
import { BallotCopy } from "./BallotCopy";
import { BallotCount } from "./BallotCount";
import { BallotLid } from "./BallotLid";
import { BallotResidents } from "./BallotResidents";
import { getBallotSceneFromFrame } from "./ballotScene/getBallotSceneFromFrame";
import { getBallotClipIds } from "./getBallotClipIds";
import { ProjectTally } from "./ProjectTally/ProjectTally";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ResidentBudgetBallots.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * Residents cast papers that all look alike. The count then takes the papers
 * out of the box in an order of its own and lays them under their projects.
 */
export function ResidentBudgetBallots({
  frame,
  input,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scene = getBallotSceneFromFrame({ frame, input, motion });
  const clipIds = getBallotClipIds(id);
  return (
    <g>
      <BallotClips ids={clipIds} />
      <BallotCopy
        projects={input.projects}
        labels={input.labels}
        closingNote={input.closingNote}
      />
      {scene.lanes.map((lane, index) => {
        return (
          <ProjectTally
            key={lane.project ? `project:${lane.project.id}` : "abstained"}
            lane={lane}
            index={index}
            abstainedLabel={input.labels.abstained}
            isTotalShown={input.showTotals}
          />
        );
      })}
      <BallotLid lift={scene.lid} opacity={scene.boxOpacity} />
      <BallotResidents residents={scene.residents} clipIds={clipIds} />
      <BallotCount
        scene={scene}
        input={input}
        accent={accent}
        openingClipId={clipIds.opening}
      />
    </g>
  );
}
