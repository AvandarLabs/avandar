import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DialoguePerson } from "./DialoguePerson";
import { DialogueTable } from "./DialogueTable";
import { Sightline } from "./Sightline";
import type { TurnState } from "../getDialogueSceneFromFrame";
import type { Input } from "../InterpretedCaseDialogue.schema";
import type { ReactNode } from "react";

type Props = {
  people: Input["people"];
  showSightlines: boolean;
  turns: readonly TurnState[];
  accent: string;
};

/**
 * The participant and the worker face each other across the table, and the
 * interpreter sits to one side. Whoever is talking right now gestures.
 */
export function DialoguePeople({
  people,
  showSightlines,
  turns: [first, second],
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {showSightlines ? <Sightline /> : undefined}
      <DialogueTable />
      <DialoguePerson
        person="participant"
        label={people.participant}
        raised={first.original.gesture}
        color={accent}
      />
      <DialoguePerson
        person="worker"
        label={people.worker}
        raised={second.original.gesture}
        color={accent}
      />
      <DialoguePerson
        person="interpreter"
        label={people.interpreter}
        raised={first.interpreted.gesture + second.interpreted.gesture}
        color={color.accentAlt}
      />
    </g>
  );
}
