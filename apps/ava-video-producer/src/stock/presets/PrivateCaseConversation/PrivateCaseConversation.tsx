import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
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
      <LabelSlots
        fits={[{ slotId: "copy.example", fieldPath: ["copy", "example"] }]}
        labels={[[input.copy.example, 48, 38, 864, 18, 1]]}
      />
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
          <LabelSlots
            fits={[{ slotId: "copy.hold", fieldPath: ["copy", "hold"] }]}
            labels={[[input.copy.hold, 48, 556, 864, 18, 2]]}
          />
        </g>
      ) : undefined}
    </g>
  );
}
