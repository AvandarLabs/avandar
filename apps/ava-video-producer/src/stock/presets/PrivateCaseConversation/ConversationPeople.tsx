import { ConversationPerson } from "./ConversationPerson/ConversationPerson";
import type { SupporterPose } from "./getConversationSceneFromFrame";
import type { Input } from "./PrivateCaseConversation.schema";
import type { SeatedRole, SeatLabel } from "./useSeatLabels";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  seatLabels: Record<SeatedRole, SeatLabel>;
  supporter: SupporterPose;
  supporterOpacity: number;
  accent: string;
};

/** All three people, in front of both rooms and the wall between them. */
export function ConversationPeople({
  input: { people },
  ...shared
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {people.map((person, index) => {
        return (
          <ConversationPerson
            key={person.id}
            person={person}
            index={index}
            {...shared}
          />
        );
      })}
    </g>
  );
}
