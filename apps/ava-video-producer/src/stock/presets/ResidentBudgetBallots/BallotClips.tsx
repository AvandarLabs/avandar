import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { BALLOT_BOX, MOUTH_TOP } from "./ballotScene/ballotScene.constants";
import type { BallotClipIds } from "./getBallotClipIds";
import type { ReactNode } from "react";

/** Everything above the closed lid, and everything above the open box. */
export function BallotClips({
  ids,
}: Readonly<{ ids: BallotClipIds }>): ReactNode {
  return (
    <defs>
      <clipPath id={ids.lid}>
        <rect x={0} y={0} width={GRAPHIC_WIDTH} height={MOUTH_TOP.box} />
      </clipPath>
      <clipPath id={ids.opening}>
        <rect x={0} y={0} width={GRAPHIC_WIDTH} height={BALLOT_BOX.top} />
      </clipPath>
    </defs>
  );
}
