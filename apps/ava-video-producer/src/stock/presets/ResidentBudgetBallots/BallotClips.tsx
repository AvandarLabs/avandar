import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { BALLOT_BOX, MOUTH_TOP } from "./ballotScene/ballotScene.constants";
import type { BallotClipIds } from "./getBallotClipIds";
import type { ReactNode } from "react";

/**
 * Shows only what is above an opening: the slot in the closed lid for papers
 * on their way in, and the rim of the open box for papers on their way out.
 */
export function BallotClips({
  ids,
}: Readonly<{ ids: BallotClipIds }>): ReactNode {
  return (
    <defs>
      <clipPath id={ids.slot}>
        <rect x={0} y={0} width={GRAPHIC_WIDTH} height={MOUTH_TOP.box} />
      </clipPath>
      <clipPath id={ids.opening}>
        <rect x={0} y={0} width={GRAPHIC_WIDTH} height={BALLOT_BOX.top} />
      </clipPath>
    </defs>
  );
}
