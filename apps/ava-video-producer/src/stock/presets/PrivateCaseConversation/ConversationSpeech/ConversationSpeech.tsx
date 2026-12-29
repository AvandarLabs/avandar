import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONVERSATION_LAYOUT } from "../PrivateCaseConversation.constants";
import { SpeechBubbleText } from "./SpeechBubbleText";
import type { ConversationScene } from "../getConversationSceneFromFrame";
import type { Input } from "../PrivateCaseConversation.schema";
import type { SeatedRole, SeatLabel } from "../useSeatLabels";
import type { SpeechText } from "./useSpeechText";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  scene: ConversationScene;
  seatLabels: Record<SeatedRole, SeatLabel>;
  accent: string;
};

/** Between the tails of the bubbles and the names under them. */
const NAME_GAP = 5;
const SIZES: SpeechText["sizes"] = [
  { fontSize: 16, maxLines: 3 },
  { fontSize: 14, maxLines: 4 },
  { fontSize: 12, maxLines: 4 },
];
/** The bubbles share the width of the room without touching. */
const REQUEST_SIDES = { left: 60, right: 336 };
const ANSWER_SIDES = { left: 344, right: 590 };

/** The participant's request and the worker's answer, each from its cue on. */
export function ConversationSpeech({
  input: { requestLabel, copy },
  scene: { request, acknowledgement },
  seatLabels: { participant, worker },
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const { seats } = CONVERSATION_LAYOUT;
  const tailY = Math.min(participant.top, worker.top) - NAME_GAP;
  return (
    <g>
      {request > 0 ? (
        <g data-speech="request" opacity={request}>
          <SpeechBubbleText
            text={requestLabel}
            fit={{ slotId: "requestLabel", fieldPath: ["requestLabel"] }}
            speaker={{ x: seats.participant.x, tailY }}
            sides={REQUEST_SIDES}
            sizes={SIZES}
            color={accent}
          />
        </g>
      ) : undefined}
      {acknowledgement > 0 ? (
        <g data-speech="acknowledgement" opacity={acknowledgement}>
          <SpeechBubbleText
            text={copy.acknowledgement}
            fit={{
              slotId: "copy.acknowledgement",
              fieldPath: ["copy", "acknowledgement"],
            }}
            speaker={{ x: seats.worker.x, tailY }}
            sides={ANSWER_SIDES}
            sizes={SIZES}
            color={color.line}
          />
        </g>
      ) : undefined}
    </g>
  );
}
