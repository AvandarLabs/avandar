import { ConversationRoom } from "./ConversationRoom";
import { SupporterChair } from "./SupporterChair";
import type { ReactNode } from "react";

type Props = {
  label: string;
  /** Whether the supporter is seated here. */
  isTaken: boolean;
  opacity: number;
};

/** Where the open door hangs. The room's name ends above it. */
const DOOR_TOP = 294;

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
        bottom={DOOR_TOP}
      />
      <SupporterChair room="waiting" />
    </g>
  );
}
