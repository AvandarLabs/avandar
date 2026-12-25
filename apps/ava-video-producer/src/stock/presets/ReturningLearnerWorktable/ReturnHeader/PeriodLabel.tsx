import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { RETURN_CUES } from "../returnCues.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReturnScene } from "../useReturnScene";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  stage: ReturnScene["stage"];
  text: string;
  type: RoomyType;
};

const PERIOD = { x: 32, y: 42, width: 896, maxLines: 1, bottom: 52 };
const STAGE_CUES = {
  before: 0,
  interruption: RETURN_CUES.away,
  return: RETURN_CUES.desk,
};
const FADE = 12;

/** The period the learner is in. Each one shows when the learner arrives. */
export function PeriodLabel({
  frame,
  stage,
  text,
  type,
}: Readonly<Props>): ReactNode {
  const cue = STAGE_CUES[stage];
  return (
    <CueFadeIn key={stage} {...{ frame, cue }} last={cue + FADE} step="reveal">
      <RoomyLabel
        {...{ ...PERIOD, text, type }}
        fit={{
          slotId: `periodLabels.${stage}`,
          fieldPath: ["periodLabels", stage],
        }}
      />
    </CueFadeIn>
  );
}
