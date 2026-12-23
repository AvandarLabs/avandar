import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConversationPartition } from "./ConversationPartition/ConversationPartition";
import { ConversationPeople } from "./ConversationPeople";
import { ConversationSpeech } from "./ConversationSpeech/ConversationSpeech";
import { getConversationSceneFromFrame } from "./getConversationSceneFromFrame";
import { MeetingRoom } from "./MeetingRoom";
import { useSeatLabels } from "./useSeatLabels";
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
  const { continuation } = scene;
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
      <ConversationPartition
        partition={input.partition}
        closure={scene.closure}
      />
      <ConversationPeople {...{ input, scene, seatLabels, accent }} />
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
