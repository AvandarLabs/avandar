import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConversationPerson } from "./ConversationPerson/ConversationPerson";
import { WaitingSpace } from "./WaitingSpace";
import type { Input } from "./PrivateCaseConversation.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; accent: string };

/** Inset visibility changes neither the meeting roles nor the walking path. */
export function ConversationPeople({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const opacity = input.showWaitingSupporter ? 1 : 1 - motion.reveal(frame, 84);
  return (
    <g>
      <WaitingSpace input={input} opacity={opacity} />
      {input.people.map((person, index) => {
        return (
          <ConversationPerson
            key={person.id}
            person={person}
            personIndex={index}
            frame={frame}
            waitingOpacity={opacity}
            accent={accent}
          />
        );
      })}
    </g>
  );
}
