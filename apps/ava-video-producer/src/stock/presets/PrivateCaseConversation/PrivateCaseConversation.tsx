import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConversationPartition } from "./ConversationPartition/ConversationPartition";
import { ConversationPeople } from "./ConversationPeople";
import { ConversationSpeech } from "./ConversationSpeech/ConversationSpeech";
import { getConversationSceneFromFrame } from "./getConversationSceneFromFrame";
import { MeetingRoom } from "./MeetingRoom";
import { useSeatLabels } from "./useSeatLabels";
import { WaitingSpace } from "./WaitingSpace";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PrivateCaseConversation.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/** The full-width lines over and under both rooms. */
const EXAMPLE = {
  ...{ x: 48, y: 38, width: 864, bottom: 50 },
  fontSize: 18,
  maxLines: 1,
  fit: { slotId: "copy.example", fieldPath: ["copy", "example"] },
} as const;
const HOLD = {
  ...{ x: 48, y: 556, width: 864, bottom: 592 },
  fontSize: 18,
  maxLines: 2,
  fit: { slotId: "copy.hold", fieldPath: ["copy", "hold"] },
} as const;

/**
 * A participant asks to speak privately and the worker agrees. The supporter
 * walks to a chair in the next room, the doorway closes behind them, and only
 * then the conversation goes on.
 */
export function PrivateCaseConversation({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scene = getConversationSceneFromFrame({ frame, motion });
  const seatLabels = useSeatLabels(input);
  const { closure, continuation, isSupporterSettled } = scene;
  // A supporter who is not to be shown still walks out in full view. They fade
  // with their room while the doorway closes behind them.
  const waitingOpacity = input.showWaitingSupporter ? 1 : 1 - closure;
  return (
    <g>
      <LabelInRoom {...EXAMPLE} text={input.copy.example} />
      <MeetingRoom
        label={input.roomLabels.meeting}
        emphasis={continuation}
        accent={accent}
      />
      <WaitingSpace
        label={input.roomLabels.waiting}
        isTaken={isSupporterSettled}
        opacity={waitingOpacity}
      />
      <ConversationPartition partition={input.partition} closure={closure} />
      <ConversationPeople
        {...{ input, seatLabels, accent }}
        supporter={scene.supporter}
        supporterOpacity={waitingOpacity}
      />
      <ConversationSpeech {...{ input, scene, seatLabels, accent }} />
      {continuation > 0 ? (
        <g data-continuation="" opacity={continuation}>
          <LabelInRoom {...HOLD} text={input.copy.hold} />
        </g>
      ) : undefined}
    </g>
  );
}
