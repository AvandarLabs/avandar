import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConversationRoom } from "./ConversationRoom";
import { SPEECH_TOP } from "./ConversationSpeech/getSpeechBubble";
import { CONVERSATION_LAYOUT } from "./PrivateCaseConversation.constants";
import { SupporterChair } from "./SupporterChair";
import { useConversationLine } from "./useConversationLine";
import { useRoomRadius } from "./useRoomRadius";
import type { ReactNode } from "react";

type Props = {
  label: string;
  /** How far the room stands out, from 0 to 1, once it is private. */
  emphasis: number;
  accent: string;
};

/** Between the room's name and the highest a bubble may reach. */
const NAME_GAP = 3;

/** The room with the table, and the chair the supporter leaves empty. */
export function MeetingRoom({
  label,
  emphasis,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const radius = useRoomRadius();
  const roomLine = useConversationLine("room");
  const privateLine = useConversationLine("privateRoom");
  const { rooms, table } = CONVERSATION_LAYOUT;
  return (
    <g>
      <ConversationRoom
        room="meeting"
        label={label}
        isReached={emphasis > 0}
        maxLines={2}
        bottom={SPEECH_TOP - NAME_GAP}
      />
      {emphasis > 0 ? (
        <g data-private-room="" opacity={emphasis}>
          <SteadyRect
            {...rooms.meeting}
            rx={radius}
            fill="none"
            stroke={accent}
            strokeWidth={privateLine}
          />
        </g>
      ) : undefined}
      <g data-furniture="table">
        <SteadyRect
          data-table="meeting"
          {...table}
          rx={radius}
          fill={color.surface}
          stroke={color.line}
          strokeWidth={roomLine}
        />
      </g>
      <SupporterChair room="meeting" />
    </g>
  );
}
