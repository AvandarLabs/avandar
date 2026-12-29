import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DialoguePeople } from "./DialoguePeople/DialoguePeople";
import { DialogueTurn } from "./DialogueTurn";
import { getDialogueLayout, WORDING_ROLES } from "./getDialogueLayout";
import { getDialogueSceneFromFrame } from "./getDialogueSceneFromFrame";
import { RoleHeading } from "./RoleHeading";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./InterpretedCaseDialogue.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/** The line that says the exchange is an example. */
const EXAMPLE = { x: 48, y: 36, width: 864, bottom: 50 };
const EXAMPLE_SIZE = 16;

/**
 * Two people talk through an interpreter. Each says something, and the
 * interpreter then says it in the other language. Originals and
 * interpretations always keep their own side or row, and every card names the
 * person who said it first.
 */
export function InterpretedCaseDialogue({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const turns = getDialogueSceneFromFrame({ frame, motion });
  const layout = getDialogueLayout(input.bubbleLayout);
  return (
    <g>
      <LabelInRoom
        {...EXAMPLE}
        text={input.labels.example}
        fontSize={EXAMPLE_SIZE}
        maxLines={2}
        fit={{ slotId: "labels.example", fieldPath: ["labels", "example"] }}
      />
      {WORDING_ROLES.map((role) => {
        return (
          <RoleHeading
            key={role}
            {...{ role, accent }}
            label={input.labels[role]}
            place={layout.headings[role]}
          />
        );
      })}
      <DialoguePeople
        {...{ turns, accent }}
        people={input.people}
        showSightlines={input.showSightlines}
      />
      {input.turns.map((turn, turnIndex) => {
        return (
          <DialogueTurn
            key={turn.id}
            {...{ input, turnIndex, layout, accent }}
            state={turns[turnIndex]}
          />
        );
      })}
    </g>
  );
}
