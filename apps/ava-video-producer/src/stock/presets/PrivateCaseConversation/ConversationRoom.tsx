import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONVERSATION_LAYOUT } from "./PrivateCaseConversation.constants";
import { RoomName, type Props as RoomNameProps } from "./RoomName";
import { useConversationLine } from "./useConversationLine";
import { useRoomRadius } from "./useRoomRadius";
import type { ReactNode } from "react";

/** One of the two rooms: its outline with its name in the upper corner. */
export function ConversationRoom(props: Readonly<RoomNameProps>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const line = useConversationLine("room");
  const radius = useRoomRadius();
  const { room } = props;
  return (
    <g>
      <SteadyRect
        data-room={room}
        {...CONVERSATION_LAYOUT.rooms[room]}
        rx={radius}
        fill="none"
        stroke={color.line}
        strokeWidth={line}
      />
      <RoomName {...props} />
    </g>
  );
}
