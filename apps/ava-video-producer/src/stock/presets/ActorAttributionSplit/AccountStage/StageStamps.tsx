import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { getStepCue } from "../../../primitives/CueFadeIn/getStepCue/getStepCue";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AccountStamp } from "../AccountStamp";
import { ACCOUNT_CUES } from "../attributionCues.constants";
import { getStageStamp } from "./getStageStamp";
import { SharedStamp } from "./SharedStamp";
import type { RoomyType } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "../ActorAttributionSplit.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  type: RoomyType;
};

/** Frames from one own stamp to the next, and those the last one keeps. */
const STEP = 4;
const LEAST_FADE = 8;

/** The one stamp both people use, and after it the stamp of each of them. */
export function StageStamps(props: Readonly<Props>): ReactNode {
  const { frame, input, accent, type } = props;
  const stagger = GraphicThemeHooks.useGraphicMotion().scaleStagger(STEP);
  const { own, seated } = ACCOUNT_CUES;
  const numSteps = input.collaborators.length;
  const steps = { cue: own, end: seated, numSteps, needed: LEAST_FADE };
  return (
    <>
      <SharedStamp {...props} />
      {input.collaborators.map(({ id, individualAccountId }, index) => {
        return (
          <CueFadeIn
            key={id}
            data-own-stamp={id}
            frame={frame}
            cue={getStepCue({ ...steps, index, stagger })}
            last={seated}
            step="reveal"
          >
            <AccountStamp
              {...getStageStamp({
                input,
                accountId: individualAccountId,
                owner: index,
              })}
              slotId={`collaborators.${index}.account`}
              card="surface"
              color={accent}
              type={type}
            />
          </CueFadeIn>
        );
      })}
    </>
  );
}
