import { ConversationRoom } from "./ConversationRoom";
import { SupporterChair } from "./SupporterChair";
import type { ReactNode } from "react";

type Props = {
  label: string;
  /** Whether the supporter is seated here. */
  isTaken: boolean;
  opacity: number;
};

/** Right over the open door, where the room's name has to end. */
const NAME_BOTTOM = 293;

/** The room next door with a chair for the supporter. */
export function WaitingSpace({
  label,
  isTaken,
  opacity,
}: Readonly<Props>): ReactNode {
  return (
    <g opacity={opacity} data-waiting-space="">
      <ConversationRoom
        room="waiting"
        label={label}
        isReached={isTaken}
        maxLines={3}
        bottom={NAME_BOTTOM}
      />
      <SupporterChair room="waiting" />
    </g>
  );
}
