import { ConversationPerson } from "./ConversationPerson/ConversationPerson";
import { WaitingSpace } from "./WaitingSpace";
import type { ConversationScene } from "./getConversationSceneFromFrame";
import type { Input } from "./PrivateCaseConversation.schema";
import type { SeatedRole, SeatLabel } from "./useSeatLabels";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  scene: ConversationScene;
  seatLabels: Record<SeatedRole, SeatLabel>;
  accent: string;
};

/**
 * All three people and the room the supporter goes to. When the waiting
 * supporter is not to be shown, they still walk out in full view. They fade
 * with their room while the doorway closes behind them.
 */
export function ConversationPeople({
  input,
  scene,
  seatLabels,
  accent,
}: Readonly<Props>): ReactNode {
  const opacity = input.showWaitingSupporter ? 1 : 1 - scene.closure;
  return (
    <g>
      <WaitingSpace
        label={input.roomLabels.waiting}
        isTaken={scene.isSupporterSettled}
        opacity={opacity}
      />
      {input.people.map((person, index) => {
        return (
          <ConversationPerson
            key={person.id}
            person={person}
            index={index}
            seatLabels={seatLabels}
            supporter={scene.supporter}
            supporterOpacity={opacity}
            accent={accent}
          />
        );
      })}
    </g>
  );
}
