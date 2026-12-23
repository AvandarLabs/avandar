import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConversationRoom } from "./ConversationRoom";
import { SPEECH_TOP } from "./ConversationSpeech/getSpeechBubble";
import { CONVERSATION_LAYOUT } from "./PrivateCaseConversation.constants";
import { SupporterChair } from "./SupporterChair";
import type { ReactNode } from "react";

type Props = {
  label: string;
  /** How far the room stands out, from 0 to 1, once it is private. */
  emphasis: number;
  accent: string;
};

/** The room with the table, and the chair the supporter leaves empty. */
export function MeetingRoom({
  label,
  emphasis,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { rooms, table } = CONVERSATION_LAYOUT;
  return (
    <g>
      <ConversationRoom
        room="meeting"
        label={label}
        isReached={emphasis > 0}
        maxLines={2}
        bottom={SPEECH_TOP}
      />
      {emphasis > 0 ? (
        <g data-private-room="" opacity={emphasis}>
          <SteadyRect
            {...rooms.meeting}
            rx={scales.corner(20)}
            fill="none"
            stroke={accent}
            strokeWidth={scales.stroke(tokens.stroke.default)}
          />
        </g>
      ) : undefined}
      <g data-furniture="table">
        <SteadyRect
          data-table="meeting"
          {...table}
          rx={scales.corner(22)}
          fill={tokens.color.surface}
          stroke={tokens.color.line}
        />
      </g>
      <SupporterChair room="meeting" />
    </g>
  );
}
