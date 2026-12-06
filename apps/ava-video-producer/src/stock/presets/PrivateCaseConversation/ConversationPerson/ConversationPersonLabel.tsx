import { LabelSlots } from "../../../primitives/LabelSlots/LabelSlots";
import { useConversationRoomFit } from "../useConversationRoomFit";
import type { Input } from "../PrivateCaseConversation.schema";
import type { ReactNode } from "react";

type Props = {
  person: Input["people"][number];
  index: number;
  isSupporter: boolean;
  travel: number;
  isInTransit: boolean;
  x: number;
};

/** Fits the person label in its room at each settled position. */
export function ConversationPersonLabel(props: Readonly<Props>): ReactNode {
  const { index, isSupporter, isInTransit, travel } = props;
  // Use the canvas during transit, including easing overshoot.
  const room = isInTransit
    ? undefined
    : isSupporter && travel === 1
      ? "waiting"
      : "meeting";
  const container = useConversationRoomFit(room);
  return (
    <LabelSlots
      fits={[
        {
          slotId: `people.${index}.label`,
          fieldPath: ["people", index, "label"],
          container,
        },
      ]}
      labels={[
        [
          props.person.label,
          props.x - 105,
          props.isSupporter ? 483 : 218,
          210,
          14,
          3,
        ],
      ]}
    />
  );
}
