import { BallotBox } from "./BallotBox";
import { BallotPaper } from "./BallotPaper/BallotPaper";
import { SideScreen } from "./SideScreen";
import type { BallotScene } from "./ballotScene/getBallotSceneFromFrame";
import type { Input } from "./ResidentBudgetBallots.schema";
import type { ReactNode } from "react";

type Props = {
  scene: BallotScene;
  input: Input;
  accent: string;
  /** Clip that ends at the open box and the side screen. */
  openingClipId: string;
};

/** Lines an ID may take on a paper in each arrangement. */
const MAX_ID_LINES = { stacks: 2, rows: 3 } as const;

/**
 * The box, the side screen and the papers that come out of them. Papers paint
 * behind both.
 */
export function BallotCount({
  scene,
  input,
  accent,
  openingClipId,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {scene.papers.map((paper, rank) => {
        return (
          <BallotPaper
            key={paper.ballot.id}
            paper={paper}
            rank={rank}
            maxLines={MAX_ID_LINES[input.tallyArrangement]}
            slotGap={scene.slotGap}
            accent={accent}
            openingClipId={openingClipId}
          />
        );
      })}
      <BallotBox label={input.labels.box} opacity={scene.boxOpacity} />
      {scene.sideScreenOpacity === undefined ? undefined : (
        <SideScreen opacity={scene.sideScreenOpacity} />
      )}
    </g>
  );
}
