import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { ACCOUNT_CUES } from "../attributionCues.constants";
import { PlacedWords } from "../PlacedWords";
import { ActionGuide } from "./ActionGuide";
import { Collaborator } from "./Collaborator";
import { StageStamps } from "./StageStamps";
import type { Input } from "../ActorAttributionSplit.schema";
import type { AttributionType } from "../useAttributionType";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  type: AttributionType;
};

/** The people, the stamps they use, and why those change. */
export function AccountStage({
  frame,
  input,
  accent,
  type,
}: Readonly<Props>): ReactNode {
  const stage = { frame, input, accent };
  return (
    <g>
      <CueFadeIn
        frame={frame}
        cue={ACCOUNT_CUES.separate}
        last={ACCOUNT_CUES.own}
        step="reveal"
      >
        <PlacedWords field="choice" copy={input.copy} type={type.words} />
      </CueFadeIn>
      {input.showActionGuides
        ? input.events.map((event, index) => {
            return (
              <ActionGuide key={event.id} {...stage} {...{ event, index }} />
            );
          })
        : undefined}
      {input.collaborators.map((person, index) => {
        return (
          <Collaborator
            key={person.id}
            {...{ person, index, accent }}
            type={type.person}
          />
        );
      })}
      <StageStamps {...stage} type={type.stamp} />
    </g>
  );
}
