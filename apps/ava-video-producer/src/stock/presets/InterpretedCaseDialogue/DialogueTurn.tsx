import { CardLink } from "./CardLink";
import { DialogueCard } from "./DialogueCard/DialogueCard";
import { WORDING_ROLES, type DialogueLayout } from "./getDialogueLayout";
import type { TurnState } from "./getDialogueSceneFromFrame";
import type { Input } from "./InterpretedCaseDialogue.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  turnIndex: number;
  layout: DialogueLayout;
  state: TurnState;
  accent: string;
};

/** What one person says, and then its interpretation with a link to it. */
export function DialogueTurn({
  input,
  turnIndex,
  layout,
  state,
  accent,
}: Readonly<Props>): ReactNode {
  const place = layout.turns[turnIndex];
  const { linked } = state.interpreted;
  return (
    <g>
      {WORDING_ROLES.map((role) => {
        return state[role].isMounted ? (
          <DialogueCard
            key={role}
            {...{ input, turnIndex, role, accent }}
            place={place[role]}
            opacity={state[role].opacity}
          />
        ) : undefined;
      })}
      {linked > 0 ? (
        <CardLink turnIndex={turnIndex} place={place.link} progress={linked} />
      ) : undefined}
    </g>
  );
}
